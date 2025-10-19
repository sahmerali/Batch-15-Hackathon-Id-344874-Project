import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getFirestore, doc, collection, query, onSnapshot, setDoc, deleteDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

const EXPLICIT_FIREBASE_CONFIG = {
    apiKey: "AIzaSyAKMTxb-4aSo3dCeeUlUBCwPmAGghQGR7U",
    authDomain: "pitch-bce06.firebaseapp.com",
    projectId: "pitch-bce06",
    storageBucket: "pitch-bce06.firebasestorage.app",
    messagingSenderId: "913926812909",
    appId: "1:913926812909:web:4141dc6c8a4d5bd4ba48e4"
};
const EXPLICIT_APP_ID = EXPLICIT_FIREBASE_CONFIG.projectId; 
const GEMINI_API_KEY = "AIzaSyB13RtCabqksrm-I7UNJm9-MipvwGjTq6U"; 

let db, auth, userId = null;
let isAppInitialized = false;

const appView = document.getElementById('app-view');
const form = document.getElementById('pitch-form');
const generateButton = document.getElementById('generate-button');
const loadingDiv = document.getElementById('loading');
const outputTextDiv = document.getElementById('output-text');
const historyDiv = document.getElementById('pitch-history');
const loadingHistoryP = document.getElementById('loading-history');
const citationSourcesDiv = document.getElementById('citation-sources');
const dashboardDiv = document.getElementById('dashboard');
const dashboardLoadingDiv = document.getElementById('dashboard-loading');
const userAvatarSpan = document.getElementById('user-avatar');
const userDisplaySpan = document.getElementById('user-display');
const userEmailSpan = document.getElementById('user-email');
const logoutButton = document.getElementById('logout-btn');
const deleteModal = document.getElementById('delete-modal');
const confirmDeleteButton = document.getElementById('confirm-delete');
const cancelDeleteButton = document.getElementById('cancel-delete');

const taglineOutput = document.getElementById('tagline-output');
const targetAudienceOutput = document.getElementById('target-audience-output');

const authView = document.getElementById('auth-view');
const loginForm = document.getElementById("loginForm");
const registerForm = document.getElementById("registerForm");
const loginError = document.getElementById("login-error");
const registerError = document.getElementById("register-error");
const registerSuccess = document.getElementById("register-success");
const loginLoading = document.getElementById("login-loading");
const registerLoading = document.getElementById("register-loading");
const showRegister = document.getElementById("show-register");
const showLogin = document.getElementById("show-login");

function showAppView(user) {
    if (user) {
        document.body.classList.add('dashboard-body');
        document.body.classList.remove('auth-body');
        
        authView.classList.add('hidden');
        appView.classList.remove('hidden');

        userId = user.uid;
        userDisplaySpan.textContent = user.displayName || 'PitchCrafter';
        userAvatarSpan.textContent = (user.displayName ? user.displayName.charAt(0) : user.email.charAt(0)).toUpperCase();
        userEmailSpan.textContent = userId;

        dashboardLoadingDiv.style.display = 'none';
        dashboardDiv.style.display = 'block';

        if (isAppInitialized) {
            setupPitchHistoryListener();
        }
    } else {
        document.body.classList.remove('dashboard-body');
        document.body.classList.add('auth-body');
        appView.classList.add('hidden');
        authView.classList.remove('hidden');
    }
}

function initializeFirebase() {
    try {
        const app = initializeApp(EXPLICIT_FIREBASE_CONFIG);
        db = getFirestore(app);
        auth = getAuth(app);
        isAppInitialized = true;
        
        onAuthStateChanged(auth, (user) => {
            if (user) {
                showAppView(user);
            } else {
                showAppView(null);
            }
        });
    } catch (error) {
        console.error("Firebase Initialization Error:", error);
        console.error("Fatal Error: Firebase failed to initialize. Check console.");
    }
}

showRegister.addEventListener("click", () => {
    document.getElementById("login-form").style.display = "none";
    document.getElementById("register-form").style.display = "block";
    registerSuccess.style.display = "none";
});

showLogin.addEventListener("click", () => {
    document.getElementById("register-form").style.display = "none";
    document.getElementById("login-form").style.display = "block";
});

registerForm.addEventListener("submit", (e) => {
    e.preventDefault();

    registerError.style.display = "none";
    registerSuccess.style.display = "none";
    registerLoading.style.display = "block";

    const name = document.getElementById("reg-username").value.trim();
    const email = document.getElementById("reg-email").value.trim();
    const password = document.getElementById("reg-password").value;
    const confirmPassword = document.getElementById("reg-confirm-password").value;

    if (password !== confirmPassword || password.length < 6 || name.length < 2 || !email.includes("@")) {
        registerLoading.style.display = "none";
        registerError.style.display = "block";
        registerError.textContent = "Please correct the errors in the form before submitting.";
        return;
    }

    createUserWithEmailAndPassword(auth, email, password)
        .then((userCredential) => {
            return userCredential.user.updateProfile({ displayName: name });
        })
        .then(() => {
            registerLoading.style.display = "none";
            registerSuccess.style.display = "block";
            setTimeout(() => {
                document.getElementById("register-form").style.display = "none";
                document.getElementById("login-form").style.display = "block";
            }, 1500);
        })
        .catch((error) => {
            registerLoading.style.display = "none";
            registerError.style.display = "block";
            registerError.textContent = error.message;
            console.error("Signup error:", error.message);
        });
});

loginForm.addEventListener("submit", (e) => {
    e.preventDefault();

    loginError.style.display = "none";
    loginLoading.style.display = "block";
    
    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;

    signInWithEmailAndPassword(auth, email, password)
        .then(() => {
            loginLoading.style.display = "none";
        })
        .catch((error) => {
            loginLoading.style.display = "none";
            loginError.style.display = "block";
            loginError.textContent = "Invalid credentials. Please try again.";
            console.error("Login error:", error.message);
        });
});

logoutButton.addEventListener('click', async () => {
    try {
        await signOut(auth);
        console.log("User signed out successfully.");
    } catch (error) {
        console.error("Logout Error:", error);
    }
});

function getPitchCollectionRef(uid) {
    return collection(db, 'artifacts', EXPLICIT_APP_ID, 'users', uid, 'pitches');
}

function setupPitchHistoryListener() {
    if (!userId) {
        console.error("Cannot set up listener: User ID is missing.");
        return;
    }

    const pitchesRef = getPitchCollectionRef(userId);
    const q = query(pitchesRef);

    loadingHistoryP.classList.remove('hidden');

    onSnapshot(q, (snapshot) => {
        const pitches = [];
        snapshot.forEach((doc) => {
            const data = doc.data();
            try {
                data.pitchData = data.pitchData ? JSON.parse(data.pitchData) : { fullPitch: 'No content' };
            } catch {
                data.pitchData = { fullPitch: 'Error loading content' };
            }
            pitches.push({ id: doc.id, ...data });
        });

        pitches.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
        renderPitchHistory(pitches);
        loadingHistoryP.classList.add('hidden'); 
    }, (error) => {
        console.error("Error listening to pitches:", error);
        historyDiv.innerHTML = `<p class="text-red-500">Error loading history: ${error.message}</p>`;
        loadingHistoryP.classList.add('hidden');
    });
}

function renderPitchHistory(pitches) {
    historyDiv.innerHTML = '';

    if (pitches.length === 0) {
        historyDiv.innerHTML = `<p class="text-center text-gray-500 italic p-4">No pitches saved yet.</p>`;
        return;
    }

    pitches.forEach(pitch => {
        const pitchCard = document.createElement('div');
        pitchCard.className = 'pitch-card p-4 rounded-lg border border-gray-200';
        
        const date = pitch.createdAt ? new Date(pitch.createdAt.toDate()).toLocaleDateString() : 'N/A';
        const problemSummary = pitch.problem || 'No Problem Defined';
        
        pitchCard.innerHTML = `
            <div class="flex justify-between items-center mb-2">
                <h4 class="text-md font-semibold text-gray-800">${pitch.startupName || 'Untitled Pitch'}</h4>
                <button data-id="${pitch.id}" class="delete-pitch text-red-500 hover:text-red-700 transition" title="Delete Pitch">
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                        <path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clip-rule="evenodd" />
                    </svg>
                </button>
            </div>
            <p class="text-sm text-gray-600 truncate">${problemSummary}</p>
            <p class="text-xs text-gray-400 mt-1">Date: ${date}</p>
        `;
        historyDiv.appendChild(pitchCard);
    });

    historyDiv.querySelectorAll('.delete-pitch').forEach(button => {
        button.addEventListener('click', (e) => {
            const pitchIdToDelete = e.currentTarget.dataset.id;
            openDeleteModal(pitchIdToDelete);
        });
    });
}

async function openDeleteModal(pitchId) {
    deleteModal.classList.remove('hidden');
    deleteModal.classList.add('flex');
    confirmDeleteButton.onclick = () => deletePitch(pitchId);
    cancelDeleteButton.onclick = closeDeleteModal;
}

function closeDeleteModal() {
    deleteModal.classList.add('hidden');
    deleteModal.classList.remove('flex');
}

async function deletePitch(pitchId) {
    closeDeleteModal();
    if (!userId) {
        console.error("Cannot delete pitch: User not authenticated.");
        return;
    }
    try {
        const pitchRef = doc(getPitchCollectionRef(userId), pitchId);
        await deleteDoc(pitchRef);
        console.log("Pitch deleted successfully:", pitchId);
    } catch (error) {
        console.error("Error deleting pitch:", error);
    }
}

async function savePitch(startupName, problem, solution, generatedData) {
    if (!userId) {
        console.error("Cannot save pitch: User not authenticated.");
        return;
    }
    try {
        const newDocRef = doc(getPitchCollectionRef(userId));
        const dataToSave = JSON.stringify(generatedData);

        await setDoc(newDocRef, {
            startupName,
            problem,
            solution,
            pitchData: dataToSave,
            createdAt: serverTimestamp(),
            userId: userId
        });
        console.log("Pitch saved successfully:", newDocRef.id);
    } catch (error) {
        console.error("Error saving pitch:", error);
    }
}

const responseSchema = {
    type: "OBJECT",
    properties: {
        tagline: { type: "STRING", description: "A short, memorable, and powerful tagline for the startup." },
        targetAudience: { type: "STRING", description: "A detailed description of the primary target audience, including demographics and key pain points." },
        fullPitch: { type: "STRING", description: "The full 200-300 word structured elevator pitch, formatted using Markdown headings." }
    },
    required: ["tagline", "targetAudience", "fullPitch"]
};

const systemPrompt = `You are PitchCraft, an elite startup pitch ghostwriter and investor expert. Your task is to generate three components: 1) A powerful Tagline, 2) A detailed Target Audience description, and 3) A structured 200-300 word Elevator Pitch. Use the provided Industry and Focus Area to tailor the tone.`;

async function generatePitch(startupName, problem, solution, industry, focusArea) {
    const userQuery = `
    Generate the three pitch components (Tagline, Target Audience, Full Pitch) using this information:
    - Startup Name: ${startupName}
    - Industry: ${industry}
    - Area of Focus: ${focusArea}
    - The Core Problem: ${problem}
    - The Core Solution: ${solution}
    
    The Full Pitch MUST follow this structure using Markdown:
    **HOOK:** [Attention-grabbing opening]
    **PROBLEM:** [State the user's defined problem and its scope.]
    **SOLUTION:** [Introduce the startup's name and its unique solution/product.]
    **TRACTION/MARKET:** [Briefly mention market potential, competitive advantage, or early success.]
    **ASK/CONCLUSION:** [A strong closing statement.]
    `;

    const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp:generateContent?key=${GEMINI_API_KEY}`;

    const payload = {
        contents: [{ parts: [{ text: userQuery }] }],
        tools: [{ "google_search": {} }],
        systemInstruction: { parts: [{ text: systemPrompt }] },
        generationConfig: {
            responseMimeType: "application/json",
            responseSchema: responseSchema
        }
    };

    const maxRetries = 3;
    let attempt = 0;

    while (attempt < maxRetries) {
        try {
            const response = await fetch(apiUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            const result = await response.json();
            const candidate = result.candidates?.[0];

            if (candidate && candidate.content?.parts?.[0]?.text) {
                const jsonText = candidate.content.parts[0].text;
                let sources = [];

                const groundingMetadata = candidate.groundingMetadata;
                if (groundingMetadata && groundingMetadata.groundingAttributions) {
                    sources = groundingMetadata.groundingAttributions
                        .map(attribution => ({
                            uri: attribution.web?.uri,
                            title: attribution.web?.title,
                        }))
                        .filter(source => source.uri && source.title);
                }
                
                const parsedJson = JSON.parse(jsonText);
                return { data: parsedJson, sources };

            } else {
                throw new Error("Model response was empty or malformed.");
            }

        } catch (error) {
            console.error(`Attempt ${attempt + 1} failed:`, error.message);
            attempt++;
            if (attempt < maxRetries) {
                const delay = Math.pow(2, attempt) * 1000;
                await new Promise(resolve => setTimeout(resolve, delay));
            } else {
                throw new Error("Failed to generate pitch after multiple retries.");
            }
        }
    }
}

form.addEventListener('submit', async (e) => {
    e.preventDefault();

    taglineOutput.textContent = "...Generating Tagline...";
    targetAudienceOutput.textContent = "...Generating Audience Profile...";

    const startupName = document.getElementById('startup-name').value.trim();
    const problem = document.getElementById('problem').value.trim();
    const solution = document.getElementById('solution').value.trim();
    const industry = document.getElementById('industry').value.trim();
    const focusArea = document.getElementById('area-of-focus').value.trim();

    if (!startupName || !problem || !solution) {
        outputTextDiv.innerHTML = '<p class="text-red-500 font-semibold">Please fill in all required fields.</p>';
        return;
    }

    loadingDiv.classList.remove('hidden');
    generateButton.disabled = true;
    outputTextDiv.innerHTML = '<p class="text-gray-500 italic">Starting pitch generation...</p>';
    citationSourcesDiv.innerHTML = '';

    try {
        const result = await generatePitch(startupName, problem, solution, industry, focusArea);
        const generatedData = result.data;

        taglineOutput.textContent = generatedData.tagline || 'Tagline not found.';
        targetAudienceOutput.textContent = generatedData.targetAudience || 'Audience not found.';
        
        outputTextDiv.innerHTML = `<pre>${generatedData.fullPitch || 'Full pitch not found.'}</pre>`;

        if (result.sources && result.sources.length > 0) {
            const uniqueSources = Array.from(new Map(result.sources.map(item => [item.uri, item])).values());
            citationSourcesDiv.innerHTML = '<h4 class="text-md font-semibold mt-4">Sources:</h4><ul class="list-disc ml-5 mt-2 space-y-1">';
            uniqueSources.forEach((source) => {
                citationSourcesDiv.innerHTML += `<li><a href="${source.uri}" target="_blank" class="text-blue-500 hover:text-blue-700">${source.title}</a></li>`;
            });
            citationSourcesDiv.innerHTML += '</ul>';
        }

        await savePitch(startupName, problem, solution, generatedData);

    } catch (error) {
        console.error("Generation Error:", error);
        outputTextDiv.innerHTML = `<p class="text-red-500 font-semibold">Error generating pitch: ${error.message}</p>`;
        taglineOutput.textContent = 'Error';
        targetAudienceOutput.textContent = 'Error';
    } finally {
        loadingDiv.classList.add('hidden');
        generateButton.disabled = false;
    }
});

initializeFirebase();