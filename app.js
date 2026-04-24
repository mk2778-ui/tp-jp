// App State
const state = {
    view: 'setup',
    sentences: [],
    currentIndex: 0,
    kuroshiro: null,
    isKuroshiroReady: false,
    currentHiraganaTarget: '',
    userInput: '',
};

// Initialize Kuroshiro (Non-blocking, with timeout)
// Initialize Kuroshiro (Non-blocking, with timeout)
async function initKuroshiro() {
    console.log("Initializing Kuroshiro...");
    try {
        if (typeof Kuroshiro === 'undefined' || typeof KuromojiAnalyzer === 'undefined') {
            throw new Error("Kuroshiro or KuromojiAnalyzer not loaded");
        }

        state.kuroshiro = new Kuroshiro();
        const analyzer = new KuromojiAnalyzer({
            dictPath: "https://cdn.jsdelivr.net/npm/kuromoji@0.1.2/dict"
        });
        
        const timeout = new Promise((_, reject) => 
            setTimeout(() => reject(new Error("Timeout")), 5000)
        );

        await Promise.race([state.kuroshiro.init(analyzer), timeout]);
        state.isKuroshiroReady = true;
        console.log("Kuroshiro ready!");
    } catch (err) {
        console.warn("Kuroshiro failed to initialize. Falling back to original text matching.", err);
    }
}

// UI Elements
const elements = {
    setupView: document.getElementById('setup-view'),
    practiceView: document.getElementById('practice-view'),
    articleInput: document.getElementById('article-input'),

    startBtn: document.getElementById('start-btn'),
    backBtn: document.getElementById('back-btn'),
    progressBar: document.getElementById('progress-bar'),
    progressText: document.getElementById('progress-text'),
    referenceSentence: document.getElementById('reference-sentence'),
    readingHint: document.getElementById('reading-hint'),
    targetTextContainer: document.getElementById('target-text-container'),
    userTextContainer: document.getElementById('user-text-container'),
    hiddenInput: document.getElementById('hidden-input'),

    accuracyStat: document.getElementById('accuracy-stat'),
    loadingOverlay: document.getElementById('loading-overlay')
};

// Initialization
document.addEventListener('DOMContentLoaded', () => {
    initKuroshiro();

    
    elements.startBtn.addEventListener('click', startPractice);
    elements.backBtn.addEventListener('click', goBack);
    elements.hiddenInput.addEventListener('input', handleTyping);
    elements.hiddenInput.addEventListener('keydown', handleKeyDown);

    
    document.addEventListener('click', (e) => {
        if (state.view === 'practice') {

            elements.hiddenInput.focus();
        }
    });
});

function showLoading(show, message = "데이터를 처리 중입니다...") {
    if (show) {
        elements.loadingOverlay.querySelector('p').innerText = message;
        elements.loadingOverlay.classList.remove('hidden');
    } else {
        elements.loadingOverlay.classList.add('hidden');
    }
}

async function startPractice() {
    const text = elements.articleInput.value.trim();
    if (!text) {
        alert("일본어 기사를 입력해주세요!");
        return;
    }



    const parts = text.split(/([。！？\n])/);
    state.sentences = parts.reduce((acc, cur, i) => {
        if (i % 2 === 0) {
            const delimiter = parts[i + 1] || '';
            const sentence = (cur + delimiter).trim();
            if (sentence && sentence.length > 0) acc.push(sentence);
        }
        return acc;
    }, []);

    if (state.sentences.length === 0) return;

    state.currentIndex = 0;
    state.view = 'practice';
    elements.setupView.classList.remove('active');
    elements.practiceView.classList.add('active');
    
    loadSentence(0);
}

function goBack() {
    state.view = 'setup';
    elements.practiceView.classList.remove('active');
    elements.setupView.classList.add('active');
}

async function loadSentence(index) {
    const sentence = state.sentences[index];
    elements.referenceSentence.innerText = sentence;
    
    let hiragana = '';
    
    // 1. Try local dictionary if ready
    if (state.isKuroshiroReady) {
        showLoading(true, "히라가나 변환 중...");
        try {
            hiragana = await state.kuroshiro.convert(sentence, { to: "hiragana", mode: "normal" });
        } catch (e) {
            console.error("Local conversion error", e);
        }
    }
    

    
    // 3. Last Fallback: Original sentence (User types exactly what they see)
    if (!hiragana) {
        hiragana = sentence;
    }

    state.currentHiraganaTarget = hiragana.replace(/\s/g, '');
    
    elements.readingHint.innerText = (hiragana !== sentence) ? `읽기: ${state.currentHiraganaTarget}` : "한자 포함 문장 그대로 입력하세요.";
    elements.targetTextContainer.innerText = state.currentHiraganaTarget;
    elements.userTextContainer.innerHTML = '';
    elements.hiddenInput.value = '';
    state.userInput = '';
    
    updateProgress();
    showLoading(false);
    elements.hiddenInput.focus();
}



function handleTyping(e) {
    const val = e.target.value;
    state.userInput = val;
    renderUserText();
}

function handleKeyDown(e) {
    if (e.key === 'Enter') {
        e.preventDefault();
        const cleanInput = state.userInput.replace(/\s/g, '');
        // Loose comparison (ignore spaces)
        if (cleanInput === state.currentHiraganaTarget) {
            nextSentence();
        } else {
            elements.userTextContainer.classList.add('shake');
            setTimeout(() => elements.userTextContainer.classList.remove('shake'), 500);
        }
    }
}

function renderUserText() {
    const target = state.currentHiraganaTarget;
    const input = state.userInput.replace(/\s/g, ''); 
    
    let html = '';
    for (let i = 0; i < input.length; i++) {
        if (i < target.length) {
            const isCorrect = input[i] === target[i];
            html += `<span class="${isCorrect ? 'char-correct' : 'char-incorrect'}">${input[i]}</span>`;
        } else {
            html += `<span class="char-incorrect">${input[i]}</span>`;
        }
    }
    
    html += `<span class="char-current"></span>`;
    elements.userTextContainer.innerHTML = html;

    if (input.length > 0) {
        let correctCount = 0;
        for (let i = 0; i < input.length; i++) {
            if (i < target.length && input[i] === target[i]) correctCount++;
        }
        const accuracy = Math.round((correctCount / input.length) * 100);
        elements.accuracyStat.innerText = `${accuracy}%`;
    } else {
        elements.accuracyStat.innerText = '100%';
    }
}

function nextSentence() {
    if (state.currentIndex < state.sentences.length - 1) {
        state.currentIndex++;
        loadSentence(state.currentIndex);

    } else {
        alert("축하합니다! 기사의 모든 문장을 완료했습니다.");
        goBack();
    }
}

function updateProgress() {
    const percent = ((state.currentIndex + 1) / state.sentences.length) * 100;
    elements.progressBar.style.width = `${percent}%`;
    elements.progressText.innerText = `${state.currentIndex + 1} / ${state.sentences.length}`;
}
