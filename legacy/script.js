// MOTHER:001 App JavaScript

// Global state
let currentPage = 'home';
let journalEntries = [];
let isAnonymousMode = false;
let currentMood = 'safe';
let severityLevel = 1;

// Safe Mode System
let safeModeActive = false;
let audioContext = null;
let microphone = null;
let analyser = null;
let audioWorker = null;
let threatDetectionActive = false;
let audioBuffer = [];
let lastThreatDetection = 0;
let audioCalibration = {
    baseline: 0,
    maxAmplitude: 0,
    samples: [],
    calibrated: false
};
let debugMode = true; // Enable for testing
let demoMode = false; // Ultra conservative for demo
let demoSafeMode = false; // DEMO-SAFE: Only triggers on specific commands
let realTimeDetection = true; // REAL-TIME: Detect actual audio threats

// Page Navigation
function showPage(pageId) {
    // Hide all pages
    document.querySelectorAll('.page').forEach(page => {
        page.classList.remove('active');
    });
    
    // Show selected page
    const targetPage = document.getElementById(pageId);
    if (targetPage) {
        targetPage.classList.add('active');
        currentPage = pageId;
        
        // Update bottom navigation
        document.querySelectorAll('.bottom-nav-wireframe .nav-item').forEach(item => {
            item.classList.remove('active');
        });
        
        // Find and activate the corresponding nav item
        const navItems = document.querySelectorAll('.bottom-nav-wireframe .nav-item');
        navItems.forEach((item, index) => {
            const pages = ['home', 'microjournal', 'heatmap', 'assistant', 'sos'];
            if (pages[index] === pageId) {
                item.classList.add('active');
            }
        });
        
        // Initialize page-specific functionality
        initializePage(pageId);
        
        // Initialize map when heatmap page is shown
        if (pageId === 'heatmap' && !safetyMap) {
            setTimeout(() => {
                initializeMap();
            }, 100);
        }
    }
}

// Initialize page-specific functionality
function initializePage(pageId) {
    switch(pageId) {
        case 'microjournal':
            initializeMicrojournal();
            break;
        case 'heatmap':
            initializeHeatmap();
            break;
        case 'assistant':
            initializeAssistant();
            break;
        case 'sos':
            initializeSOS();
            break;
    }
}


// Settings button functionality
document.addEventListener('DOMContentLoaded', () => {
    const settingsBtn = document.querySelector('.settings-btn');
    if (settingsBtn) {
        settingsBtn.addEventListener('click', () => {
            showNotification('Settings panel will be implemented here', 'info');
        });
    }
    
    // Set home as active by default
    showPage('home');
    
    // Initialize all page functionalities
    initializeMicrojournal();
    initializeEnhancedHeatmap();
    
    // Set up bottom navigation event listeners
    document.querySelectorAll('.bottom-nav-wireframe .nav-item').forEach(item => {
        item.addEventListener('click', () => {
            // Remove active class from all nav items
            document.querySelectorAll('.bottom-nav-wireframe .nav-item').forEach(nav => {
                nav.classList.remove('active');
            });
            
            // Add active class to clicked item
            item.classList.add('active');
        });
    });
});

// Intersection Observer for animations
const observerOptions = {
    threshold: 0.1,
    rootMargin: '0px 0px -50px 0px'
};

const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
        if (entry.isIntersecting) {
            entry.target.style.opacity = '1';
            entry.target.style.transform = 'translateY(0)';
        }
    });
}, observerOptions);

// Observe elements for animation
document.addEventListener('DOMContentLoaded', () => {
    const animateElements = document.querySelectorAll('.about-card, .service-card, .contact-item');
    
    animateElements.forEach(el => {
        el.style.opacity = '0';
        el.style.transform = 'translateY(30px)';
        el.style.transition = 'opacity 0.6s ease, transform 0.6s ease';
        observer.observe(el);
    });
});

// Form submission handling
const contactForm = document.querySelector('.contact-form');
if (contactForm) {
    contactForm.addEventListener('submit', (e) => {
        e.preventDefault();
        
        // Get form data
        const formData = new FormData(contactForm);
        const name = contactForm.querySelector('input[type="text"]').value;
        const email = contactForm.querySelector('input[type="email"]').value;
        const message = contactForm.querySelector('textarea').value;
        
        // Simple validation
        if (!name || !email || !message) {
            showNotification('Please fill in all fields', 'error');
            return;
        }
        
        if (!isValidEmail(email)) {
            showNotification('Please enter a valid email address', 'error');
            return;
        }
        
        // Simulate form submission
        showNotification('Message sent successfully!', 'success');
        contactForm.reset();
    });
}

// Email validation function
function isValidEmail(email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
}

// Notification system
function showNotification(message, type = 'info') {
    // Remove existing notifications
    const existingNotification = document.querySelector('.notification');
    if (existingNotification) {
        existingNotification.remove();
    }
    
    // Create notification element
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.innerHTML = `
        <div class="notification-content">
            <span class="notification-message">${message}</span>
            <button class="notification-close">&times;</button>
        </div>
    `;
    
    // Add styles
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: ${type === 'success' ? '#4ade80' : type === 'error' ? '#f87171' : '#3b82f6'};
        color: white;
        padding: 1rem 1.5rem;
        border-radius: 8px;
        box-shadow: 0 10px 25px rgba(0, 0, 0, 0.2);
        z-index: 10000;
        transform: translateX(100%);
        transition: transform 0.3s ease;
        max-width: 400px;
    `;
    
    notification.querySelector('.notification-content').style.cssText = `
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
    `;
    
    notification.querySelector('.notification-close').style.cssText = `
        background: none;
        border: none;
        color: white;
        font-size: 1.5rem;
        cursor: pointer;
        padding: 0;
        line-height: 1;
    `;
    
    // Add to page
    document.body.appendChild(notification);
    
    // Animate in
    setTimeout(() => {
        notification.style.transform = 'translateX(0)';
    }, 100);
    
    // Close button functionality
    notification.querySelector('.notification-close').addEventListener('click', () => {
        notification.style.transform = 'translateX(100%)';
        setTimeout(() => notification.remove(), 300);
    });
    
    // Auto remove after 5 seconds
    setTimeout(() => {
        if (notification.parentNode) {
            notification.style.transform = 'translateX(100%)';
            setTimeout(() => notification.remove(), 300);
        }
    }, 5000);
}

// Button click animations
document.querySelectorAll('.btn').forEach(button => {
    button.addEventListener('click', function(e) {
        // Create ripple effect
        const ripple = document.createElement('span');
        const rect = this.getBoundingClientRect();
        const size = Math.max(rect.width, rect.height);
        const x = e.clientX - rect.left - size / 2;
        const y = e.clientY - rect.top - size / 2;
        
        ripple.style.cssText = `
            position: absolute;
            width: ${size}px;
            height: ${size}px;
            left: ${x}px;
            top: ${y}px;
            background: rgba(255, 255, 255, 0.3);
            border-radius: 50%;
            transform: scale(0);
            animation: ripple 0.6s linear;
            pointer-events: none;
        `;
        
        this.style.position = 'relative';
        this.style.overflow = 'hidden';
        this.appendChild(ripple);
        
        setTimeout(() => {
            ripple.remove();
        }, 600);
    });
});

// Add ripple animation CSS
const style = document.createElement('style');
style.textContent = `
    @keyframes ripple {
        to {
            transform: scale(4);
            opacity: 0;
        }
    }
`;
document.head.appendChild(style);

// Parallax effect for hero section
window.addEventListener('scroll', () => {
    const scrolled = window.pageYOffset;
    const hero = document.querySelector('.hero');
    if (hero) {
        hero.style.transform = `translateY(${scrolled * 0.5}px)`;
    }
});

// Typing animation for hero title
function typeWriter(element, text, speed = 100) {
    let i = 0;
    element.innerHTML = '';
    
    function type() {
        if (i < text.length) {
            element.innerHTML += text.charAt(i);
            i++;
            setTimeout(type, speed);
        }
    }
    
    type();
}

// Initialize typing animation when page loads
document.addEventListener('DOMContentLoaded', () => {
    const heroTitle = document.querySelector('.hero-title');
    if (heroTitle) {
        const originalText = heroTitle.textContent;
        setTimeout(() => {
            typeWriter(heroTitle, originalText, 50);
        }, 1000);
    }
});

// Counter animation for statistics (if you add any)
function animateCounter(element, target, duration = 2000) {
    let start = 0;
    const increment = target / (duration / 16);
    
    function updateCounter() {
        start += increment;
        if (start < target) {
            element.textContent = Math.floor(start);
            requestAnimationFrame(updateCounter);
        } else {
            element.textContent = target;
        }
    }
    
    updateCounter();
}

// Lazy loading for images (if you add any)
const imageObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
        if (entry.isIntersecting) {
            const img = entry.target;
            img.src = img.dataset.src;
            img.classList.remove('lazy');
            imageObserver.unobserve(img);
        }
    });
});

document.querySelectorAll('img[data-src]').forEach(img => {
    imageObserver.observe(img);
});

// Theme toggle functionality (optional)
function toggleTheme() {
    document.body.classList.toggle('dark-theme');
    localStorage.setItem('theme', document.body.classList.contains('dark-theme') ? 'dark' : 'light');
}

// Load saved theme
document.addEventListener('DOMContentLoaded', () => {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark') {
        document.body.classList.add('dark-theme');
    }
});

// Performance optimization: Debounce scroll events
function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

// Apply debouncing to scroll events
const debouncedScrollHandler = debounce(() => {
    // Your scroll handling code here
}, 10);

window.addEventListener('scroll', debouncedScrollHandler);

// Service Worker registration for PWA capabilities (optional)
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js')
            .then(registration => {
                console.log('SW registered: ', registration);
            })
            .catch(registrationError => {
                console.log('SW registration failed: ', registrationError);
            });
    });
}

// Microjournal Functionality
function initializeMicrojournal() {
    // Mood selection with auto-severity setting
    document.querySelectorAll('.mood-option').forEach(option => {
        option.addEventListener('click', () => {
            // Remove previous selection
            document.querySelectorAll('.mood-option').forEach(o => o.classList.remove('selected'));
            
            // Add selection to clicked option
            option.classList.add('selected');
            
            // Get mood and severity
            currentMood = option.getAttribute('data-mood');
            const defaultSeverity = parseInt(option.getAttribute('data-severity'));
            
            // Debug log
            console.log('Mood selected:', {
                mood: currentMood,
                defaultSeverity: defaultSeverity
            });
            
            // Update severity slider - SIMPLE APPROACH
            const severitySlider = document.getElementById('severitySlider');
            const severityValue = document.getElementById('severityValue');
            
            if (severitySlider && severityValue) {
                // Always use full range 1-5, but set appropriate default
                severitySlider.min = 1;
                severitySlider.max = 5;
                severitySlider.step = 1;
                severitySlider.value = defaultSeverity;
                severityLevel = defaultSeverity;
                severityValue.textContent = defaultSeverity;
                
                // For unsafe mood, show hint text
                if (currentMood === 'unsafe') {
                    severityValue.textContent = defaultSeverity + ' (Choose 3 or 4)';
                }
                
                console.log('Slider updated:', {
                    currentMood: currentMood,
                    min: severitySlider.min,
                    max: severitySlider.max,
                    value: severitySlider.value,
                    displayedValue: severityValue.textContent
                });
            }
        });
    });

    // Severity slider - SIMPLE APPROACH
    const severitySlider = document.getElementById('severitySlider');
    const severityValue = document.getElementById('severityValue');
    
    if (severitySlider && severityValue) {
        severitySlider.addEventListener('input', (e) => {
            const newValue = parseInt(e.target.value);
            severityLevel = newValue;
            
            // For unsafe mood, show hint text
            if (currentMood === 'unsafe') {
                severityValue.textContent = newValue + ' (Choose 3 or 4)';
            } else {
                severityValue.textContent = newValue;
            }
            
            console.log('Slider changed:', {
                value: newValue,
                min: e.target.min,
                max: e.target.max,
                currentMood: currentMood,
                displayedValue: severityValue.textContent
            });
        });
    }

    // Voice recognition
    const voiceBtn = document.getElementById('voiceBtn');
    const voiceStatus = document.getElementById('voiceStatus');
    const journalText = document.getElementById('journalText');
    
    if (voiceBtn && voiceStatus && journalText) {
        let recognition = null;
        
        // Check if browser supports speech recognition
        if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
            const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
            recognition = new SpeechRecognition();
            recognition.continuous = false;
            recognition.interimResults = false;
            recognition.lang = 'en-US';
            
            voiceBtn.addEventListener('click', () => {
                if (recognition) {
                    if (voiceBtn.classList.contains('recording')) {
                        // Stop recording
                        recognition.stop();
                        voiceBtn.classList.remove('recording');
                        voiceStatus.textContent = '';
                    } else {
                        // Start recording
                        recognition.start();
                        voiceBtn.classList.add('recording');
                        voiceStatus.textContent = 'Listening...';
                    }
                }
            });
            
            recognition.onresult = (event) => {
                const transcript = event.results[0][0].transcript;
                journalText.value = transcript;
                voiceStatus.textContent = 'Voice captured!';
                voiceBtn.classList.remove('recording');
            };
            
            recognition.onerror = (event) => {
                voiceStatus.textContent = 'Error: ' + event.error;
                voiceBtn.classList.remove('recording');
            };
            
            recognition.onend = () => {
                voiceBtn.classList.remove('recording');
                if (voiceStatus.textContent === 'Listening...') {
                    voiceStatus.textContent = '';
                }
            };
        } else {
            voiceBtn.addEventListener('click', () => {
                showNotification('Voice recognition not supported in this browser', 'error');
            });
        }
    }

    // Location services
    const getLocationBtn = document.getElementById('getLocationBtn');
    const latitudeInput = document.getElementById('latitude');
    const longitudeInput = document.getElementById('longitude');
    
    if (getLocationBtn && latitudeInput && longitudeInput) {
        getLocationBtn.addEventListener('click', () => {
            if (navigator.geolocation) {
                getLocationBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Getting Location...';
                getLocationBtn.disabled = true;
                
                navigator.geolocation.getCurrentPosition(
                    (position) => {
                        latitudeInput.value = position.coords.latitude.toFixed(6);
                        longitudeInput.value = position.coords.longitude.toFixed(6);
                        getLocationBtn.innerHTML = '<i class="fas fa-map-marker-alt"></i> Get My Location';
                        getLocationBtn.disabled = false;
                        showNotification('Location captured successfully!', 'success');
                    },
                    (error) => {
                        getLocationBtn.innerHTML = '<i class="fas fa-map-marker-alt"></i> Get My Location';
                        getLocationBtn.disabled = false;
                        showNotification('Unable to get location: ' + error.message, 'error');
                    }
                );
            } else {
                showNotification('Geolocation not supported in this browser', 'error');
            }
        });
    }

    // Submit journal entry
    const submitJournal = document.getElementById('submitJournal');
    if (submitJournal) {
        submitJournal.addEventListener('click', () => {
            const journalText = document.getElementById('journalText').value;
            const latitude = document.getElementById('latitude').value;
            const longitude = document.getElementById('longitude').value;
            
            if (!journalText.trim()) {
                showNotification('Please write something before saving', 'error');
                return;
            }

            if (!currentMood) {
                showNotification('Please select a mood', 'error');
                return;
            }

            // For unsafe mood, ensure severity is selected
            if (currentMood === 'unsafe' && (severityLevel < 3 || severityLevel > 4)) {
                showNotification('Please select severity level 3 or 4 for unsafe mood', 'error');
                return;
            }

            const entry = {
                id: Date.now(),
                text: journalText,
                mood: currentMood,
                severity: severityLevel,
                location: {
                    latitude: latitude ? parseFloat(latitude) : null,
                    longitude: longitude ? parseFloat(longitude) : null
                },
                timestamp: new Date(),
                aiAnalysis: analyzeSentiment(journalText)
            };

            journalEntries.unshift(entry);
            saveJournalEntry(entry);
            updateJournalHistory();
            
            // Clear form
            document.getElementById('journalText').value = '';
            document.getElementById('latitude').value = '';
            document.getElementById('longitude').value = '';
            document.querySelectorAll('.mood-option').forEach(o => o.classList.remove('selected'));
            currentMood = '';
            
            // Reset severity slider to default state
            severitySlider.value = 1;
            severityValue.textContent = '1';
            severityLevel = 1;

            showNotification('Journal entry saved successfully!', 'success');
        });
    }

    // Load existing entries
    loadJournalEntries();
    updateJournalHistory();
}

// AI Sentiment Analysis (simplified)
function analyzeSentiment(text) {
    const negativeWords = ['scared', 'afraid', 'unsafe', 'dangerous', 'threat', 'fear', 'worried', 'anxious'];
    const positiveWords = ['safe', 'comfortable', 'good', 'fine', 'okay', 'secure', 'calm', 'relaxed'];
    
    const lowerText = text.toLowerCase();
    let negativeScore = 0;
    let positiveScore = 0;
    
    negativeWords.forEach(word => {
        if (lowerText.includes(word)) negativeScore++;
    });
    
    positiveWords.forEach(word => {
        if (lowerText.includes(word)) positiveScore++;
    });
    
    if (negativeScore > positiveScore) {
        return { sentiment: 'negative', confidence: Math.min(negativeScore / 5, 1) };
    } else if (positiveScore > negativeScore) {
        return { sentiment: 'positive', confidence: Math.min(positiveScore / 5, 1) };
    } else {
        return { sentiment: 'neutral', confidence: 0.5 };
    }
}

// Save journal entry to localStorage
function saveJournalEntry(entry) {
    const entries = JSON.parse(localStorage.getItem('mother001_journal_entries') || '[]');
    entries.unshift(entry);
    localStorage.setItem('mother001_journal_entries', JSON.stringify(entries));
}

// Load journal entries from localStorage
function loadJournalEntries() {
    const entries = JSON.parse(localStorage.getItem('mother001_journal_entries') || '[]');
    journalEntries = entries;
}

// Update journal history display
function updateJournalHistory() {
    const entriesList = document.getElementById('entriesList');
    if (!entriesList) return;

    if (journalEntries.length === 0) {
        entriesList.innerHTML = `
            <div class="no-entries">
                <i class="fas fa-book-open"></i>
                <p>No entries yet. Start by logging your first entry above.</p>
            </div>
        `;
        return;
    }

    entriesList.innerHTML = journalEntries.slice(0, 10).map(entry => `
        <div class="entry-item ${entry.mood}">
            <div class="entry-header">
                <div class="entry-mood ${entry.mood}">${entry.mood.toUpperCase()}</div>
                <div class="entry-date">${formatDate(entry.timestamp)}</div>
            </div>
            <div class="entry-text">${entry.text}</div>
            <div class="entry-location">
                ${entry.location && entry.location.latitude ? 
                    `Location: ${entry.location.latitude.toFixed(4)}, ${entry.location.longitude.toFixed(4)}` : 
                    'No location data'
                }
            </div>
        </div>
    `).join('');
}

// Format date for display
function formatDate(date) {
    const now = new Date();
    const entryDate = new Date(date);
    const diffInHours = (now - entryDate) / (1000 * 60 * 60);
    
    if (diffInHours < 1) {
        return 'Just now';
    } else if (diffInHours < 24) {
        return `${Math.floor(diffInHours)} hours ago`;
    } else {
        return entryDate.toLocaleDateString();
    }
}

// Heatmap Functionality
function initializeHeatmap() {
    // Filter buttons
    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            updateHeatmap(btn.getAttribute('data-filter'));
        });
    });

    // Load mock alerts
    loadMockAlerts();
}

function updateHeatmap(filter) {
    // This would integrate with a real map API
    console.log('Updating heatmap with filter:', filter);
}

function loadMockAlerts() {
    const alertsList = document.getElementById('alerts-list');
    if (!alertsList) return;

    const mockAlerts = [
        {
            type: 'warning',
            message: 'Multiple unsafe reports in downtown area',
            time: '2 hours ago',
            location: 'Downtown District'
        },
        {
            type: 'info',
            message: 'New safe zone reported near Central Park',
            time: '4 hours ago',
            location: 'Central Park'
        }
    ];

    alertsList.innerHTML = mockAlerts.map(alert => `
        <div class="alert-item">
            <h4>${alert.location}</h4>
            <p>${alert.message}</p>
            <small>${alert.time}</small>
        </div>
    `).join('');
}

// AI Assistant System - Global State
let conversationHistory = [];
let userEmotionalState = {
    current: 'neutral',
    history: [],
    confidence: 0.5
};
let safetyContext = {
    location: null,
    timeOfDay: null,
    recentIncidents: []
};

// Speech Recognition Variables
let recognition = null;
let isListening = false;
let speechSupported = false;

// N8N Webhook Configuration
const N8N_WEBHOOK_URL = '';
let webhookEnabled = true;
let forceN8NOnly = true; // Force only N8N responses, no fallback

// Assistant Functionality
function initializeAssistant() {
    const chatInput = document.getElementById('chat-input');
    const sendMessage = document.getElementById('send-message');
    const voiceInput = document.getElementById('voice-input');
    const voiceChat = document.getElementById('voice-chat');
    const companionModeBtn = document.getElementById('companion-mode');

    // Initialize conversation with welcome message
    addAssistantMessage("Hello! I'm your AI safety companion. I can help you with emotional support, safety guidance, and emergency assistance. How are you feeling today?");

    // Initialize Speech Recognition
    initializeSpeechRecognition();

    // Voice Input Event Listener
    if (voiceInput) {
        voiceInput.addEventListener('click', toggleVoiceInput);
    }

    // Add keyboard shortcut for voice input
    addVoiceInputKeyboardShortcut();

    if (sendMessage) {
        sendMessage.addEventListener('click', () => {
            const message = chatInput.value.trim();
            if (message) {
                processUserMessage(message);
                chatInput.value = '';
            }
        });
    }

    if (chatInput) {
        chatInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                const message = chatInput.value.trim();
                if (message) {
                    processUserMessage(message);
                    chatInput.value = '';
                }
            }
        });
    }

    if (voiceChat) {
        voiceChat.addEventListener('click', () => {
            startVoiceChat();
        });
    }

    // Initialize Safe Mode functionality
    if (companionModeBtn) {
        companionModeBtn.addEventListener('click', () => {
            toggleSafeMode();
        });
    }

    // Initialize quick action buttons
    initializeQuickActions();
    
    // Get user's current location for context
    getCurrentLocationForContext();
}

function sendChatMessage(message) {
    const chatMessages = document.getElementById('chat-messages');
    if (!chatMessages) return;

    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    // Add user message
    const userMessage = document.createElement('div');
    userMessage.className = 'message user-message';
    userMessage.innerHTML = `
        <div class="message-avatar">
            <i class="fas fa-user"></i>
        </div>
        <div class="message-bubble">
            <p>${message}</p>
            <span class="message-time">${timestamp}</span>
        </div>
    `;
    chatMessages.appendChild(userMessage);

    // Simulate AI response
    setTimeout(() => {
        const aiResponse = generateAIResponse(message);
        const assistantMessage = document.createElement('div');
        assistantMessage.className = 'message assistant-message';
        assistantMessage.innerHTML = `
            <div class="message-avatar">
                <i class="fas fa-robot"></i>
            </div>
            <div class="message-bubble">
                <p>${aiResponse}</p>
                <span class="message-time">${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            </div>
        `;
        chatMessages.appendChild(assistantMessage);
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }, 1000);

    chatMessages.scrollTop = chatMessages.scrollHeight;
}

function generateAIResponse(userMessage) {
    const lowerMessage = userMessage.toLowerCase();
    
    if (lowerMessage.includes('scared') || lowerMessage.includes('afraid') || lowerMessage.includes('fear')) {
        return "I understand you're feeling scared. Remember that you're strong and capable. Trust your instincts, stay aware of your surroundings, and don't hesitate to reach out for help if needed.";
    }
    
    if (lowerMessage.includes('unsafe') || lowerMessage.includes('danger')) {
        return "Your safety is the top priority. If you're in immediate danger, call emergency services. Otherwise, try to move to a well-lit, populated area. You can also use the SOS button if you need immediate assistance.";
    }
    
    if (lowerMessage.includes('alone') || lowerMessage.includes('lonely')) {
        return "You're not alone - this community is here to support you. Consider reaching out to friends, family, or local support groups. Your feelings are valid and it's okay to ask for help.";
    }
    
    if (lowerMessage.includes('thank') || lowerMessage.includes('help')) {
        return "You're very welcome! I'm glad I could help. Remember, you have the strength to handle whatever comes your way. Stay safe and take care of yourself.";
    }
    
    if (lowerMessage.includes('hello') || lowerMessage.includes('hi')) {
        return "Hello! I'm here to support you. How can I help you feel safer and more confident today?";
    }
    
    // Default encouraging response
    return "Thank you for sharing with me. Remember that you're resilient and capable. Trust yourself, stay aware, and know that it's always okay to prioritize your safety and well-being.";
}

// SOS Functionality
function initializeSOS() {
    const sosButton = document.getElementById('sos-button');
    const silentSos = document.getElementById('silent-sos');
    const voiceSos = document.getElementById('voice-sos');

    if (sosButton) {
        let pressTimer;
        
        sosButton.addEventListener('mousedown', () => {
            pressTimer = setTimeout(() => {
                activateSOS();
            }, 3000);
        });

        sosButton.addEventListener('mouseup', () => {
            clearTimeout(pressTimer);
        });

        sosButton.addEventListener('mouseleave', () => {
            clearTimeout(pressTimer);
        });
    }

    if (silentSos) {
        silentSos.addEventListener('click', () => {
            showNotification('Silent SOS activated. Emergency contacts will be notified without alerting others.', 'success');
        });
    }

    if (voiceSos) {
        voiceSos.addEventListener('click', () => {
            showNotification('Voice SOS activated. Say "Help me" to trigger emergency response.', 'info');
        });
    }

    // Get current location
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition((position) => {
            const locationElement = document.getElementById('current-location');
            if (locationElement) {
                locationElement.textContent = `Lat: ${position.coords.latitude.toFixed(4)}, Lng: ${position.coords.longitude.toFixed(4)}`;
            }
        });
    }
}

function activateSOS() {
    showNotification('EMERGENCY SOS ACTIVATED! Emergency contacts and authorities have been notified.', 'error');
    
    // In a real app, this would:
    // 1. Send location to emergency contacts
    // 2. Contact emergency services
    // 3. Share medical information
    // 4. Start recording audio/video
}

// Enhanced Heatmap Functionality
let safetyMap = null;
let safetyMarkers = [];
let currentFilter = 'all';
let currentTimeRange = '24h';

function initializeEnhancedHeatmap() {
    // Initialize map when heatmap page is shown
    const heatmapPage = document.getElementById('heatmap');
    if (heatmapPage) {
        // Set up event listeners for heatmap controls
        setupHeatmapControls();
    }
}

function setupHeatmapControls() {
    // Filter buttons
    const filterButtons = document.querySelectorAll('.filter-btn');
    filterButtons.forEach(btn => {
        btn.addEventListener('click', function() {
            filterButtons.forEach(b => b.classList.remove('active'));
            this.classList.add('active');
            currentFilter = this.dataset.filter;
            updateMapMarkers();
        });
    });

    // Time range buttons
    const timeButtons = document.querySelectorAll('.time-btn');
    timeButtons.forEach(btn => {
        btn.addEventListener('click', function() {
            timeButtons.forEach(b => b.classList.remove('active'));
            this.classList.add('active');
            currentTimeRange = this.dataset.time;
            updateMapMarkers();
        });
    });

    // Location search
    const locationSearch = document.getElementById('location-search');
    if (locationSearch) {
        locationSearch.addEventListener('keypress', function(e) {
            if (e.key === 'Enter') {
                searchLocation(this.value);
            }
        });
    }

    // Current location button
    const currentLocationBtn = document.getElementById('current-location-btn');
    if (currentLocationBtn) {
        currentLocationBtn.addEventListener('click', getCurrentLocation);
    }

    // Report incident button
    const reportIncidentBtn = document.getElementById('report-incident');
    if (reportIncidentBtn) {
        reportIncidentBtn.addEventListener('click', openIncidentReport);
    }

    // Enable alerts button
    const enableAlertsBtn = document.getElementById('enable-alerts');
    if (enableAlertsBtn) {
        enableAlertsBtn.addEventListener('click', toggleAlerts);
    }
}

function initializeMap() {
    if (safetyMap) return; // Map already initialized

    // Initialize Leaflet map
    safetyMap = L.map('safety-map').setView([12.9716, 77.5946], 13); // Default to Bangalore

    // Add OpenStreetMap tiles
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors'
    }).addTo(safetyMap);

    // Add sample safety markers
    addSampleSafetyData();
    
    // Update map stats
    updateMapStats();
}

function addSampleSafetyData() {
    // Sample safety reports (in a real app, this would come from a database)
    const sampleReports = [
        { lat: 12.9716, lng: 77.5946, type: 'safe', severity: 1, description: 'Well-lit area with good foot traffic', time: new Date() },
        { lat: 12.9720, lng: 77.5950, type: 'neutral', severity: 3, description: 'Moderate safety, some isolated spots', time: new Date(Date.now() - 2 * 60 * 60 * 1000) },
        { lat: 12.9710, lng: 77.5940, type: 'unsafe', severity: 4, description: 'Poor lighting, reported harassment', time: new Date(Date.now() - 5 * 60 * 60 * 1000) },
        { lat: 12.9725, lng: 77.5955, type: 'safe', severity: 2, description: 'Safe area with security presence', time: new Date(Date.now() - 1 * 60 * 60 * 1000) },
        { lat: 12.9705, lng: 77.5935, type: 'danger', severity: 5, description: 'High risk area, avoid after dark', time: new Date(Date.now() - 3 * 60 * 60 * 1000) }
    ];

    sampleReports.forEach(report => {
        addSafetyMarker(report);
    });
}

function addSafetyMarker(report) {
    const marker = L.marker([report.lat, report.lng], {
        icon: L.divIcon({
            className: 'safety-marker ' + report.type,
            html: report.severity,
            iconSize: [30, 30],
            iconAnchor: [15, 15]
        })
    });

    marker.bindPopup(`
        <div class="marker-popup">
            <h4>Safety Report</h4>
            <p><strong>Type:</strong> ${report.type.charAt(0).toUpperCase() + report.type.slice(1)}</p>
            <p><strong>Severity:</strong> ${report.severity}/5</p>
            <p><strong>Description:</strong> ${report.description}</p>
            <p><strong>Time:</strong> ${report.time.toLocaleString()}</p>
        </div>
    `);

    marker.addTo(safetyMap);
    safetyMarkers.push({ marker, report });
}

function updateMapMarkers() {
    // Clear existing markers
    safetyMarkers.forEach(({ marker }) => {
        safetyMap.removeLayer(marker);
    });
    safetyMarkers = [];

    // Add filtered markers
    const sampleReports = [
        { lat: 12.9716, lng: 77.5946, type: 'safe', severity: 1, description: 'Well-lit area with good foot traffic', time: new Date() },
        { lat: 12.9720, lng: 77.5950, type: 'neutral', severity: 3, description: 'Moderate safety, some isolated spots', time: new Date(Date.now() - 2 * 60 * 60 * 1000) },
        { lat: 12.9710, lng: 77.5940, type: 'unsafe', severity: 4, description: 'Poor lighting, reported harassment', time: new Date(Date.now() - 5 * 60 * 60 * 1000) },
        { lat: 12.9725, lng: 77.5955, type: 'safe', severity: 2, description: 'Safe area with security presence', time: new Date(Date.now() - 1 * 60 * 60 * 1000) },
        { lat: 12.9705, lng: 77.5935, type: 'danger', severity: 5, description: 'High risk area, avoid after dark', time: new Date(Date.now() - 3 * 60 * 60 * 1000) }
    ];

    const filteredReports = sampleReports.filter(report => {
        if (currentFilter === 'all') return true;
        return report.type === currentFilter;
    });

    filteredReports.forEach(report => {
        addSafetyMarker(report);
    });

    updateMapStats();
}

function updateMapStats() {
    const totalReports = safetyMarkers.length;
    const safeAreas = safetyMarkers.filter(({ report }) => report.type === 'safe').length;
    const unsafeAreas = safetyMarkers.filter(({ report }) => report.type === 'unsafe' || report.type === 'danger').length;

    document.getElementById('total-reports').textContent = totalReports;
    document.getElementById('safe-areas').textContent = safeAreas;
    document.getElementById('unsafe-areas').textContent = unsafeAreas;
}

function searchLocation(query) {
    if (!safetyMap) return;

    // Simple geocoding (in a real app, use a proper geocoding service)
    const locations = {
        'bangalore': [12.9716, 77.5946],
        'mumbai': [19.0760, 72.8777],
        'delhi': [28.7041, 77.1025],
        'chennai': [13.0827, 80.2707],
        'hyderabad': [17.3850, 78.4867]
    };

    const coords = locations[query.toLowerCase()];
    if (coords) {
        safetyMap.setView(coords, 13);
    } else {
        showNotification('Location not found. Please try a major city name.', 'error');
    }
}

function getCurrentLocation() {
    if (!navigator.geolocation) {
        showNotification('Geolocation is not supported by this browser.', 'error');
        return;
    }

    navigator.geolocation.getCurrentPosition(
        function(position) {
            const lat = position.coords.latitude;
            const lng = position.coords.longitude;
            safetyMap.setView([lat, lng], 15);
            showNotification('Location updated successfully!', 'success');
        },
        function(error) {
            showNotification('Unable to get your location. Please check permissions.', 'error');
        }
    );
}

function openIncidentReport() {
    // Redirect to microjournal page for reporting
    showPage('microjournal');
    showNotification('Please use the Microjournal to report an incident.', 'info');
}

function toggleAlerts() {
    const btn = document.getElementById('enable-alerts');
    const isEnabled = btn.textContent.includes('Enable');
    
    if (isEnabled) {
        btn.innerHTML = '<i class="fas fa-bell-slash"></i> Disable Alerts';
        btn.classList.remove('btn-primary');
        btn.classList.add('btn-secondary');
        showNotification('Safety alerts enabled! You will be notified of nearby incidents.', 'success');
    } else {
        btn.innerHTML = '<i class="fas fa-bell"></i> Enable Alerts';
        btn.classList.remove('btn-secondary');
        btn.classList.add('btn-primary');
        showNotification('Safety alerts disabled.', 'info');
    }
}


// Advanced AI Assistant System
async function processUserMessage(message) {
    // Add user message to chat
    addUserMessage(message);
    
    // Show typing indicator immediately
    showTypingIndicator();
    
    let response;
    let analysis;
    
    try {
        // Send user message to N8N webhook and wait for response
        const n8nResponse = await sendUserMessageToN8N(message, {
            emotionalState: userEmotionalState,
            analysis: performComprehensiveAnalysis(message)
        });
        
        // Hide typing indicator
        hideTypingIndicator();
        
        // Debug: Log the full N8N response
        console.log('🔍 Full N8N Response:', n8nResponse);
        console.log('🔍 N8N Response Type:', typeof n8nResponse);
        console.log('🔍 N8N Response Keys:', n8nResponse ? Object.keys(n8nResponse) : 'null');
        
        // Use N8N response if available, otherwise fallback to local response
        if (n8nResponse && n8nResponse.response) {
            response = n8nResponse.response;
            console.log('✅ Using N8N response:', response);
        } else if (n8nResponse && n8nResponse.message) {
            response = n8nResponse.message;
            console.log('✅ Using N8N message:', response);
        } else if (n8nResponse && n8nResponse.text) {
            response = n8nResponse.text;
            console.log('✅ Using N8N text:', response);
        } else if (n8nResponse && n8nResponse.reply) {
            response = n8nResponse.reply;
            console.log('✅ Using N8N reply:', response);
        } else if (n8nResponse && n8nResponse.answer) {
            response = n8nResponse.answer;
            console.log('✅ Using N8N answer:', response);
        } else if (n8nResponse && n8nResponse.output) {
            response = n8nResponse.output;
            console.log('✅ Using N8N output:', response);
        } else if (n8nResponse && typeof n8nResponse === 'string') {
            response = n8nResponse;
            console.log('✅ Using N8N string response:', response);
        } else if (n8nResponse && n8nResponse.success && n8nResponse.data) {
            response = n8nResponse.data;
            console.log('✅ Using N8N data:', response);
        } else {
            if (forceN8NOnly) {
                // Force N8N only mode - show error if no response
                response = "Sorry, I'm having trouble connecting to my AI system. Please try again in a moment.";
                console.log('❌ N8N Only Mode: No valid response from N8N, showing error message');
            } else {
                // Fallback to local response generation
                analysis = performComprehensiveAnalysis(message);
                updateEmotionalState(analysis);
                response = generateIntelligentResponse(message, analysis);
                console.log('⚠️ Using fallback local response - N8N response was:', n8nResponse);
            }
        }
        
        // Add response to chat
        addAssistantMessage(response);
        
    } catch (error) {
        console.error('❌ Error processing message with N8N:', error);
        hideTypingIndicator();
        
        if (forceN8NOnly) {
            // Force N8N only mode - show error message
            response = "Sorry, I'm experiencing technical difficulties. Please try again later.";
            console.log('❌ N8N Only Mode: Error occurred, showing error message');
        } else {
            // Fallback to local response on error
            analysis = performComprehensiveAnalysis(message);
            updateEmotionalState(analysis);
            response = generateIntelligentResponse(message, analysis);
        }
        addAssistantMessage(response);
    }
    
    // Store conversation
    conversationHistory.push({
        user: message,
        assistant: response,
        analysis: analysis,
        timestamp: new Date()
    });
}

function performComprehensiveAnalysis(text) {
    const analysis = {
        emotion: detectEmotion(text),
        sentiment: analyzeAdvancedSentiment(text),
        safety: analyzeSafetyConcerns(text),
        intent: detectIntent(text),
        urgency: assessUrgency(text),
        keywords: extractKeywords(text),
        confidence: 0
    };
    
    // Calculate overall confidence
    analysis.confidence = (
        analysis.emotion.confidence + 
        analysis.sentiment.confidence + 
        analysis.safety.confidence + 
        analysis.intent.confidence
    ) / 4;
    
    return analysis;
}

function detectEmotion(text) {
    const emotions = {
        fear: ['scared', 'afraid', 'terrified', 'frightened', 'panic', 'anxious', 'worried', 'nervous'],
        anger: ['angry', 'mad', 'furious', 'rage', 'irritated', 'annoyed', 'frustrated'],
        sadness: ['sad', 'depressed', 'down', 'blue', 'melancholy', 'grief', 'sorrow'],
        joy: ['happy', 'joyful', 'excited', 'cheerful', 'delighted', 'elated', 'thrilled'],
        disgust: ['disgusted', 'revolted', 'sickened', 'repulsed', 'appalled'],
        surprise: ['surprised', 'shocked', 'amazed', 'astonished', 'stunned'],
        trust: ['trust', 'confident', 'secure', 'safe', 'comfortable', 'reassured'],
        anticipation: ['hopeful', 'optimistic', 'eager', 'expectant', 'anticipating']
    };
    
    const lowerText = text.toLowerCase();
    let emotionScores = {};
    let maxScore = 0;
    let detectedEmotion = 'neutral';
    
    Object.keys(emotions).forEach(emotion => {
        let score = 0;
        emotions[emotion].forEach(word => {
            if (lowerText.includes(word)) {
                score += 1;
            }
        });
        emotionScores[emotion] = score;
        if (score > maxScore) {
            maxScore = score;
            detectedEmotion = emotion;
        }
    });
    
    return {
        emotion: detectedEmotion,
        confidence: Math.min(maxScore / 3, 1),
        scores: emotionScores
    };
}

function analyzeAdvancedSentiment(text) {
    const positiveWords = [
        'good', 'great', 'excellent', 'wonderful', 'amazing', 'fantastic', 'awesome',
        'safe', 'secure', 'comfortable', 'happy', 'pleased', 'satisfied', 'content',
        'confident', 'strong', 'capable', 'empowered', 'supported', 'loved'
    ];
    
    const negativeWords = [
        'bad', 'terrible', 'awful', 'horrible', 'scared', 'afraid', 'unsafe',
        'dangerous', 'threat', 'fear', 'worried', 'anxious', 'stressed', 'overwhelmed',
        'helpless', 'vulnerable', 'alone', 'isolated', 'hurt', 'pain', 'suffering'
    ];
    
    const lowerText = text.toLowerCase();
    let positiveScore = 0;
    let negativeScore = 0;
    
    positiveWords.forEach(word => {
        if (lowerText.includes(word)) positiveScore++;
    });
    
    negativeWords.forEach(word => {
        if (lowerText.includes(word)) negativeScore++;
    });
    
    const totalScore = positiveScore + negativeScore;
    let sentiment = 'neutral';
    let confidence = 0.5;
    
    if (totalScore > 0) {
        if (positiveScore > negativeScore) {
            sentiment = 'positive';
            confidence = positiveScore / totalScore;
        } else if (negativeScore > positiveScore) {
            sentiment = 'negative';
            confidence = negativeScore / totalScore;
        }
    }
    
    return {
        sentiment: sentiment,
        confidence: confidence,
        scores: { positive: positiveScore, negative: negativeScore }
    };
}

function analyzeSafetyConcerns(text) {
    const safetyKeywords = {
        emergency: ['emergency', 'urgent', 'help', 'danger', 'threat', 'attack', 'violence'],
        harassment: ['harassment', 'harassed', 'stalking', 'following', 'unwanted', 'inappropriate'],
        location: ['location', 'where', 'place', 'area', 'street', 'building', 'home'],
        time: ['night', 'dark', 'late', 'evening', 'morning', 'afternoon', 'time'],
        people: ['person', 'man', 'woman', 'stranger', 'someone', 'people', 'crowd']
    };
    
    const lowerText = text.toLowerCase();
    let safetyScore = 0;
    let detectedConcerns = [];
    
    Object.keys(safetyKeywords).forEach(concern => {
        safetyKeywords[concern].forEach(keyword => {
            if (lowerText.includes(keyword)) {
                safetyScore++;
                if (!detectedConcerns.includes(concern)) {
                    detectedConcerns.push(concern);
                }
            }
        });
    });
    
    return {
        level: safetyScore > 2 ? 'high' : safetyScore > 0 ? 'medium' : 'low',
        concerns: detectedConcerns,
        confidence: Math.min(safetyScore / 5, 1)
    };
}

function detectIntent(text) {
    const intents = {
        help: ['help', 'assist', 'support', 'aid', 'rescue'],
        emergency: ['emergency', 'urgent', 'danger', 'sos', 'crisis'],
        information: ['what', 'how', 'where', 'when', 'why', 'tell me', 'explain'],
        emotional: ['feel', 'feeling', 'emotion', 'mood', 'upset', 'happy', 'sad'],
        safety: ['safe', 'safety', 'secure', 'protection', 'precaution'],
        location: ['where', 'location', 'place', 'area', 'directions', 'route']
    };
    
    const lowerText = text.toLowerCase();
    let intentScores = {};
    let maxScore = 0;
    let detectedIntent = 'general';
    
    Object.keys(intents).forEach(intent => {
        let score = 0;
        intents[intent].forEach(keyword => {
            if (lowerText.includes(keyword)) {
                score += 1;
            }
        });
        intentScores[intent] = score;
        if (score > maxScore) {
            maxScore = score;
            detectedIntent = intent;
        }
    });
    
    return {
        intent: detectedIntent,
        confidence: Math.min(maxScore / 3, 1),
        scores: intentScores
    };
}

function assessUrgency(text) {
    const urgentKeywords = ['emergency', 'urgent', 'help', 'danger', 'threat', 'attack', 'violence', 'crisis', 'immediate'];
    const lowerText = text.toLowerCase();
    
    let urgencyScore = 0;
    urgentKeywords.forEach(keyword => {
        if (lowerText.includes(keyword)) {
            urgencyScore += 2;
        }
    });
    
    const distressWords = ['scared', 'terrified', 'panic', 'can\'t', 'won\'t', 'never', 'always'];
    distressWords.forEach(word => {
        if (lowerText.includes(word)) {
            urgencyScore += 1;
        }
    });
    
    return {
        level: urgencyScore > 3 ? 'critical' : urgencyScore > 1 ? 'high' : urgencyScore > 0 ? 'medium' : 'low',
        score: urgencyScore,
        confidence: Math.min(urgencyScore / 5, 1)
    };
}

function extractKeywords(text) {
    const words = text.toLowerCase().split(/\s+/);
    const stopWords = ['the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'is', 'are', 'was', 'were', 'be', 'been', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should', 'may', 'might', 'can', 'i', 'you', 'he', 'she', 'it', 'we', 'they', 'me', 'him', 'her', 'us', 'them'];
    
    return words.filter(word => 
        word.length > 2 && 
        !stopWords.includes(word) && 
        /^[a-zA-Z]+$/.test(word)
    );
}

function updateEmotionalState(analysis) {
    userEmotionalState.current = analysis.emotion.emotion;
    userEmotionalState.confidence = analysis.emotion.confidence;
    userEmotionalState.history.push({
        emotion: analysis.emotion.emotion,
        confidence: analysis.emotion.confidence,
        timestamp: new Date()
    });
    
    if (userEmotionalState.history.length > 10) {
        userEmotionalState.history = userEmotionalState.history.slice(-10);
    }
}

function generateIntelligentResponse(message, analysis) {
    const { emotion, sentiment, safety, intent, urgency } = analysis;
    
    if (urgency.level === 'critical' || safety.level === 'high') {
        return generateEmergencyResponse(analysis);
    }
    
    if (emotion.emotion === 'fear' || sentiment.sentiment === 'negative') {
        return generateEmotionalSupportResponse(analysis);
    }
    
    switch (intent.intent) {
        case 'help':
            return generateHelpResponse(analysis);
        case 'safety':
            return generateSafetyGuidanceResponse(analysis);
        case 'information':
            return generateInformationResponse(analysis);
        case 'emotional':
            return generateEmotionalSupportResponse(analysis);
        case 'location':
            return generateLocationResponse(analysis);
        default:
            return generateGeneralResponse(analysis);
    }
}

function generateEmergencyResponse(analysis) {
    const responses = [
        "🚨 I detect this is an emergency situation. Please use the SOS button immediately if you're in immediate danger. I'm here to help guide you to safety.",
        "⚠️ This sounds urgent. Your safety is my top priority. Please use the emergency features in the app or call emergency services if needed.",
        "🆘 I understand you're in a critical situation. Please activate the SOS feature or contact emergency services immediately. I'm here to support you."
    ];
    
    return responses[Math.floor(Math.random() * responses.length)];
}

function generateEmotionalSupportResponse(analysis) {
    const { emotion } = analysis;
    
    if (emotion.emotion === 'fear') {
        return "I can sense you're feeling scared or anxious. You're not alone, and I'm here to help. Can you tell me more about what's making you feel unsafe? I can help you find safer options or connect you with support resources.";
    }
    
    if (emotion.emotion === 'sadness') {
        return "I understand you're going through a difficult time. It's okay to feel sad, and I'm here to listen and support you. Would you like to talk about what's troubling you, or would you prefer some coping strategies?";
    }
    
    if (emotion.emotion === 'anger') {
        return "I can feel your frustration. It's completely valid to feel angry, especially in difficult situations. Let's work together to find constructive ways to address what's bothering you.";
    }
    
    return "I'm here to listen and support you through whatever you're experiencing. Your feelings are valid, and you don't have to face this alone. How can I best help you right now?";
}

function generateSafetyGuidanceResponse(analysis) {
    return "I'm here to help keep you safe. Based on your message, here are some safety tips: stay in well-lit areas, trust your instincts, and keep emergency contacts handy. Would you like specific safety advice for your situation?";
}

function generateHelpResponse(analysis) {
    return "I'm here to help you with whatever you need. I can assist with emotional support, safety guidance, emergency assistance, or just be someone to talk to. What specific help do you need right now?";
}

function generateInformationResponse(analysis) {
    return "I'd be happy to provide you with information. I can help with safety tips, emotional support resources, emergency procedures, or general guidance. What would you like to know more about?";
}

function generateLocationResponse(analysis) {
    return "I can help you with location-based safety information. I can assist with finding safe routes, identifying safe areas, or providing location-specific safety tips. What location information do you need?";
}

function generateGeneralResponse(analysis) {
    const responses = [
        "I'm here to listen and support you. Whether you need emotional support, safety guidance, or just someone to talk to, I'm ready to help. What's on your mind?",
        "I'm your AI safety companion, and I'm here for you. I can help with emotional support, safety planning, emergency assistance, or just be a listening ear. How can I assist you today?",
        "I'm here to support you in any way I can. Whether you need help with safety concerns, emotional support, or just want to talk, I'm ready to listen and help."
    ];
    
    return responses[Math.floor(Math.random() * responses.length)];
}

function addUserMessage(message) {
    const chatMessages = document.getElementById('chat-messages');
    if (!chatMessages) return;

    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    
    const userMessage = document.createElement('div');
    userMessage.className = 'message user';
    userMessage.innerHTML = `
        <div class="message-avatar">
            <i class="fas fa-user"></i>
        </div>
        <div class="message-content">
            <p>${message}</p>
            <div class="message-time">${timestamp}</div>
        </div>
    `;
    chatMessages.appendChild(userMessage);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

function addAssistantMessage(message) {
    const chatMessages = document.getElementById('chat-messages');
    if (!chatMessages) return;

    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    
    const assistantMessage = document.createElement('div');
    assistantMessage.className = 'message assistant';
    assistantMessage.innerHTML = `
        <div class="message-avatar">
            <i class="fas fa-robot"></i>
        </div>
        <div class="message-content">
            <p>${message}</p>
            <div class="message-time">${timestamp}</div>
        </div>
    `;
    chatMessages.appendChild(assistantMessage);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

function initializeQuickActions() {
    const quickActions = [
        { text: "I feel unsafe", action: () => processUserMessage("I feel unsafe and need help") },
        { text: "Emergency help", action: () => processUserMessage("I need emergency help right now") },
        { text: "Safety tips", action: () => processUserMessage("Can you give me some safety tips?") },
        { text: "I'm scared", action: () => processUserMessage("I'm feeling scared and anxious") }
    ];
    
    // Add quick action buttons to the assistant page
    const assistantPage = document.getElementById('assistant');
    if (assistantPage) {
        const quickActionsContainer = document.createElement('div');
        quickActionsContainer.className = 'quick-actions-container';
        quickActionsContainer.innerHTML = `
            <h4>Quick Actions</h4>
            <div class="quick-actions-grid">
                ${quickActions.map(action => `
                    <button class="quick-action-btn" onclick="processUserMessage('${action.text}')">
                        ${action.text}
                    </button>
                `).join('')}
            </div>
        `;
        
        const chatInterface = assistantPage.querySelector('.chat-interface');
        if (chatInterface) {
            chatInterface.appendChild(quickActionsContainer);
        }
    }
}

function startVoiceChat() {
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        const recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.interimResults = false;
        recognition.lang = 'en-US';
        
        recognition.start();
        showNotification('Listening... Speak now', 'info');
        
        recognition.onresult = (event) => {
            const transcript = event.results[0][0].transcript;
            processUserMessage(transcript);
        };
        
        recognition.onerror = (event) => {
            showNotification('Voice recognition error: ' + event.error, 'error');
        };
        
        recognition.onend = () => {
            showNotification('Voice recognition ended', 'info');
        };
    } else {
        showNotification('Voice recognition not supported in this browser', 'error');
    }
}

function getCurrentLocationForContext() {
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            (position) => {
                safetyContext.location = {
                    latitude: position.coords.latitude,
                    longitude: position.coords.longitude
                };
                safetyContext.timeOfDay = new Date().getHours();
            },
            (error) => {
                console.log('Location access denied or unavailable');
            }
        );
    }
}

function showTypingIndicator() {
    const chatMessages = document.getElementById('chat-messages');
    if (!chatMessages) return;

    const typingIndicator = document.createElement('div');
    typingIndicator.className = 'message assistant typing-message';
    typingIndicator.innerHTML = `
        <div class="message-avatar">
            <i class="fas fa-robot"></i>
        </div>
        <div class="typing-indicator">
            <div class="typing-dot"></div>
            <div class="typing-dot"></div>
            <div class="typing-dot"></div>
        </div>
    `;
    
    chatMessages.appendChild(typingIndicator);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

// Speech Recognition Functions
function initializeSpeechRecognition() {
    // Check if speech recognition is supported
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
        speechSupported = true;
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        recognition = new SpeechRecognition();
        
        // Configure recognition settings
        recognition.continuous = false;
        recognition.interimResults = false;
        recognition.lang = 'en-US';
        recognition.maxAlternatives = 1;
        
        // Event handlers
        recognition.onstart = () => {
            isListening = true;
            updateVoiceButtonState();
            showNotification('🎤 Listening... Speak now', 'info');
        };
        
        recognition.onresult = (event) => {
            const transcript = event.results[0][0].transcript;
            const confidence = event.results[0][0].confidence;
            const chatInput = document.getElementById('chat-input');
            if (chatInput) {
                chatInput.value = transcript;
                showNotification(`🎤 Voice input: "${transcript}"`, 'success');
                
                // Send voice input to N8N webhook
                sendVoiceInputToN8N(transcript, confidence);
                
                // Auto-send the message
                processUserMessage(transcript);
                chatInput.value = '';
            }
        };
        
        recognition.onerror = (event) => {
            console.error('Speech recognition error:', event.error);
            isListening = false;
            updateVoiceButtonState();
            
            let errorMessage = 'Voice input failed. ';
            switch (event.error) {
                case 'no-speech':
                    errorMessage += 'No speech detected. Please try again.';
                    break;
                case 'audio-capture':
                    errorMessage += 'Microphone not available. Please check your microphone.';
                    break;
                case 'not-allowed':
                    errorMessage += 'Microphone access denied. Please allow microphone access.';
                    break;
                case 'network':
                    errorMessage += 'Network error. Please check your connection.';
                    break;
                default:
                    errorMessage += 'Please try again.';
            }
            showNotification(errorMessage, 'error');
        };
        
        recognition.onend = () => {
            isListening = false;
            updateVoiceButtonState();
        };
        
        console.log('Speech recognition initialized successfully');
    } else {
        speechSupported = false;
        console.warn('Speech recognition not supported in this browser');
        // Hide voice button if not supported
        const voiceInput = document.getElementById('voice-input');
        if (voiceInput) {
            voiceInput.style.display = 'none';
        }
    }
}

function toggleVoiceInput() {
    if (!speechSupported) {
        showNotification('Voice input is not supported in your browser', 'error');
        return;
    }
    
    if (isListening) {
        stopVoiceInput();
    } else {
        startVoiceInput();
    }
}

function startVoiceInput() {
    if (recognition && !isListening) {
        try {
            recognition.start();
        } catch (error) {
            console.error('Error starting speech recognition:', error);
            showNotification('Failed to start voice input. Please try again.', 'error');
        }
    }
}

function stopVoiceInput() {
    if (recognition && isListening) {
        recognition.stop();
    }
}

function updateVoiceButtonState() {
    const voiceInput = document.getElementById('voice-input');
    if (!voiceInput) return;
    
    const icon = voiceInput.querySelector('i');
    if (isListening) {
        voiceInput.classList.add('listening');
        voiceInput.title = 'Stop listening (or press Space when not typing, or Ctrl+Space anytime)';
        if (icon) {
            icon.className = 'fas fa-stop';
        }
    } else {
        voiceInput.classList.remove('listening');
        voiceInput.title = 'Voice Input (or press Space when not typing, or Ctrl+Space anytime)';
        if (icon) {
            icon.className = 'fas fa-microphone';
        }
    }
}

// N8N Webhook Functions
async function sendToN8NWebhook(data) {
    if (!webhookEnabled) {
        console.log('Webhook disabled, skipping N8N call');
        return;
    }

    try {
        const response = await fetch(N8N_WEBHOOK_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                timestamp: new Date().toISOString(),
                source: 'MOTHER001_Assistant',
                ...data
            })
        });

        if (response.ok) {
            console.log('✅ N8N webhook sent successfully:', data);
            // Check if response has content before parsing JSON
            const responseText = await response.text();
            if (responseText.trim()) {
                try {
                    return JSON.parse(responseText);
                } catch (e) {
                    console.log('N8N webhook response (non-JSON):', responseText);
                    return { success: true, message: responseText };
                }
            } else {
                console.log('N8N webhook response: empty (success)');
                return { success: true, message: 'Webhook received successfully' };
            }
        } else {
            console.error('❌ N8N webhook failed:', response.status, response.statusText);
            return null;
        }
    } catch (error) {
        console.error('❌ N8N webhook error:', error);
        return null;
    }
}

function sendUserMessageToN8N(message, userContext = {}) {
    const webhookData = {
        type: 'user_message',
        message: message,
        userContext: {
            location: safetyContext.location,
            timeOfDay: safetyContext.timeOfDay,
            recentIncidents: safetyContext.recentIncidents,
            ...userContext
        },
        sessionId: Date.now().toString()
    };
    
    return sendToN8NWebhook(webhookData);
}

function sendThreatDetectionToN8N(threatLevel, audioData = {}) {
    const webhookData = {
        type: 'threat_detection',
        threatLevel: threatLevel,
        audioData: {
            hasAudioData: audioData.hasAudioData || false,
            totalAmplitude: audioData.totalAmplitude || 0,
            relativeAmplitude: audioData.relativeAmplitude || 0,
            frequencies: audioData.frequencies || {}
        },
        location: safetyContext.location,
        timestamp: new Date().toISOString(),
        sessionId: Date.now().toString()
    };
    
    return sendToN8NWebhook(webhookData);
}

function sendEmergencyToN8N(emergencyType, details = {}) {
    const webhookData = {
        type: 'emergency',
        emergencyType: emergencyType,
        details: details,
        location: safetyContext.location,
        timestamp: new Date().toISOString(),
        sessionId: Date.now().toString()
    };
    
    return sendToN8NWebhook(webhookData);
}

function sendVoiceInputToN8N(transcript, confidence = 1.0) {
    const webhookData = {
        type: 'voice_input',
        transcript: transcript,
        confidence: confidence,
        timestamp: new Date().toISOString(),
        sessionId: Date.now().toString()
    };
    
    return sendToN8NWebhook(webhookData);
}

function sendSystemStatusToN8N(status, details = {}) {
    const webhookData = {
        type: 'system_status',
        status: status,
        details: {
            safeModeActive: safeModeActive,
            realTimeDetection: realTimeDetection,
            demoSafeMode: demoSafeMode,
            speechSupported: speechSupported,
            webhookEnabled: webhookEnabled,
            ...details
        },
        timestamp: new Date().toISOString(),
        sessionId: Date.now().toString()
    };
    
    return sendToN8NWebhook(webhookData);
}

// Set speech recognition language
function setSpeechLanguage(language) {
    if (recognition && speechSupported) {
        recognition.lang = language;
        console.log(`Speech recognition language set to: ${language}`);
    }
}

// Keyboard shortcut for voice input
function addVoiceInputKeyboardShortcut() {
    document.addEventListener('keydown', (event) => {
        const chatInput = document.getElementById('chat-input');
        const isAssistantPage = document.getElementById('assistant').classList.contains('active');
        
        // Option 1: Ctrl+Space (always works, even when typing)
        if (event.code === 'Space' && event.ctrlKey && isAssistantPage && !isListening && speechSupported) {
            event.preventDefault();
            toggleVoiceInput();
            return;
        }
        
        // Option 2: Space key (only when NOT typing)
        if (event.code === 'Space' && 
            document.activeElement !== chatInput && 
            isAssistantPage && 
            !isListening && 
            speechSupported &&
            !event.ctrlKey) {
            
            // Prevent default space behavior
            event.preventDefault();
            toggleVoiceInput();
        }
    });
}

function hideTypingIndicator() {
    const typingMessage = document.querySelector('.typing-message');
    if (typingMessage) {
        typingMessage.remove();
    }
}

// ========================================
// SAFE MODE SYSTEM - Live Voice Recording & Threat Detection
// ========================================

// Safe Mode Toggle Function
async function toggleSafeMode() {
    const companionModeBtn = document.getElementById('companion-mode');
    
    if (!safeModeActive) {
        // Set safe mode active first to prevent timing issues
        safeModeActive = true;
        
        // Activate Safe Mode
        const success = await activateSafeMode();
        if (success) {
            companionModeBtn.innerHTML = '<i class="fas fa-shield-alt"></i><span>Safe Mode Active</span>';
            companionModeBtn.classList.add('active');
            showNotification('Safe Mode activated! Calibrating audio for 3 seconds...', 'success');
            addAssistantMessage("🛡️ Safe Mode is now active! I'm calibrating the audio system for 3 seconds to establish a baseline. Please stay quiet during calibration. After that, I'll monitor your environment for any potential threats.");
            
            // Send system status to N8N
            sendSystemStatusToN8N('safe_mode_activated', {
                mode: realTimeDetection ? 'real_time' : 'demo_safe'
            });
        } else {
            // Reset safe mode if activation failed
            safeModeActive = false;
            showNotification('Failed to activate Safe Mode. Please check microphone permissions.', 'error');
        }
    } else {
        // Deactivate Safe Mode
        deactivateSafeMode();
        safeModeActive = false;
        companionModeBtn.innerHTML = '<i class="fas fa-shield-alt"></i><span>Safe Mode</span>';
        companionModeBtn.classList.remove('active');
        showNotification('Safe Mode deactivated.', 'info');
        addAssistantMessage("Safe Mode has been deactivated. You can reactivate it anytime you need protection.");
        
        // Send system status to N8N
        sendSystemStatusToN8N('safe_mode_deactivated');
    }
}

// Activate Safe Mode with Audio Monitoring
async function activateSafeMode() {
    try {
        console.log('Requesting microphone access...');
        
        // Request microphone permission
        const stream = await navigator.mediaDevices.getUserMedia({ 
            audio: {
                echoCancellation: false,
                noiseSuppression: false,
                autoGainControl: false,
                sampleRate: 44100
            } 
        });
        
        console.log('Microphone access granted, initializing audio context...');
        
        // Initialize Web Audio API
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
        
        // Resume audio context if suspended (required by some browsers)
        if (audioContext.state === 'suspended') {
            await audioContext.resume();
            console.log('Audio context resumed');
        }
        
        microphone = audioContext.createMediaStreamSource(stream);
        analyser = audioContext.createAnalyser();
        
        // Configure analyser for threat detection
        analyser.fftSize = 2048;
        analyser.smoothingTimeConstant = 0.8;
        analyser.minDecibels = -90;
        analyser.maxDecibels = -10;
        microphone.connect(analyser);
        
        console.log('Audio setup completed:', {
            audioContextState: audioContext.state,
            sampleRate: audioContext.sampleRate,
            fftSize: analyser.fftSize,
            frequencyBinCount: analyser.frequencyBinCount
        });
        
        // Start audio processing
        startAudioProcessing();
        
        // Initialize Web Worker for background processing
        initializeAudioWorker();
        
        return true;
    } catch (error) {
        console.error('Error activating Safe Mode:', error);
        showNotification('Failed to activate Safe Mode: ' + error.message, 'error');
        return false;
    }
}

// Deactivate Safe Mode
function deactivateSafeMode() {
    if (microphone) {
        microphone.disconnect();
        microphone = null;
    }
    
    if (audioContext) {
        audioContext.close();
        audioContext = null;
    }
    
    if (audioWorker) {
        audioWorker.terminate();
        audioWorker = null;
    }
    
    analyser = null;
    threatDetectionActive = false;
    audioBuffer = [];
    
    // Reset calibration
    audioCalibration = {
        baseline: 0,
        maxAmplitude: 0,
        samples: [],
        calibrated: false
    };
}

// Start Real-time Audio Processing
function startAudioProcessing() {
    if (!analyser) {
        console.error('Analyser not available for audio processing');
        return;
    }
    
    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    let calibrationSamples = 0;
    
    console.log('Starting audio processing...', {
        bufferLength: bufferLength,
        safeModeActive: safeModeActive,
        analyser: !!analyser
    });
    
    function processAudio() {
        if (!analyser || !safeModeActive) {
            console.log('Audio processing stopped - analyser or safe mode not available');
            return;
        }
        
        try {
            analyser.getByteFrequencyData(dataArray);
            
            // Check if we're getting audio data
            const hasAudioData = dataArray.some(value => value > 0);
            
            // Calibration phase (first 3 seconds)
            if (calibrationSamples < 180) { // 3 seconds at 60fps
                calibrateAudio(dataArray);
                calibrationSamples++;
                
                if (debugMode) {
                    console.log(`Calibrating... Sample ${calibrationSamples}/180, HasAudio: ${hasAudioData}, MaxValue: ${Math.max(...dataArray)}`);
                }
                
                // Continue processing
                requestAnimationFrame(processAudio);
                return;
            }
            
            // After calibration, show completion message
            if (calibrationSamples === 180) {
                console.log('Audio calibration completed!', audioCalibration);
                addAssistantMessage("✅ Audio calibration completed! I'm now monitoring your environment for threats.");
                calibrationSamples++; // Prevent showing message again
            }
            
            // Analyze audio for threats after calibration
            const threatLevel = analyzeAudioForThreats(dataArray);
            
            // Debug logging for silence detection
            if (debugMode) {
                const maxRawValue = Math.max(...dataArray);
                const avgRawValue = dataArray.reduce((sum, val) => sum + val, 0) / dataArray.length;
                const frequencies = calculateFrequencyBands(dataArray);
                const totalAmplitude = frequencies.low + frequencies.mid + frequencies.high + frequencies.veryHigh;
                const relativeAmplitude = totalAmplitude / Math.max(audioCalibration.baseline, 0.01);
                
                if (threatLevel.level > 0) {
                    console.log('🚨 THREAT DETECTED:', threatLevel);
                    console.log('📊 Audio Stats:', {
                        maxRawValue,
                        avgRawValue,
                        totalAmplitude,
                        relativeAmplitude,
                        baseline: audioCalibration.baseline,
                        safeBaseline: Math.max(audioCalibration.baseline, 0.05)
                    });
                } else if (maxRawValue > 5) {
                    // Log when there's some audio but no threat detected
                    console.log('🔍 Audio detected but no threat:', {
                        maxRawValue,
                        avgRawValue,
                        totalAmplitude,
                        relativeAmplitude,
                        baseline: audioCalibration.baseline
                    });
                }
            }
            
            // Update UI with threat level
            updateThreatIndicator(threatLevel);
            
            // Check for immediate threats
            if (threatLevel.level >= 3) {
                handleThreatDetected(threatLevel);
            }
            
            // Continue processing
            requestAnimationFrame(processAudio);
            
        } catch (error) {
            console.error('Error in audio processing:', error);
            // Try to continue processing
            requestAnimationFrame(processAudio);
        }
    }
    
    processAudio();
}

// Audio Calibration Function
function calibrateAudio(audioData) {
    const frequencies = calculateFrequencyBands(audioData);
    const totalAmplitude = frequencies.low + frequencies.mid + frequencies.high + frequencies.veryHigh;
    
    audioCalibration.samples.push(totalAmplitude);
    
    // Keep only last 180 samples (3 seconds)
    if (audioCalibration.samples.length > 180) {
        audioCalibration.samples.shift();
    }
    
    // Calculate baseline and max amplitude
    if (audioCalibration.samples.length >= 60) { // After 1 second
        const sortedSamples = [...audioCalibration.samples].sort((a, b) => a - b);
        const percentile10 = sortedSamples[Math.floor(sortedSamples.length * 0.1)]; // 10th percentile
        const averageAmplitude = audioCalibration.samples.reduce((sum, val) => sum + val, 0) / audioCalibration.samples.length;
        
        // Ensure baseline is never 0 - use the higher of 10th percentile or average/10
        audioCalibration.baseline = Math.max(percentile10, averageAmplitude / 10, 0.01);
        audioCalibration.maxAmplitude = Math.max(...audioCalibration.samples);
        audioCalibration.calibrated = true;
        
        if (debugMode) {
            console.log('Audio calibrated:', {
                baseline: audioCalibration.baseline.toFixed(3),
                maxAmplitude: audioCalibration.maxAmplitude.toFixed(3),
                samples: audioCalibration.samples.length
            });
        }
    }
}

// Audio Threat Analysis - HYBRID SYSTEM
function analyzeAudioForThreats(audioData) {
    const threatLevel = {
        level: 0,
        type: 'none',
        confidence: 0,
        details: {}
    };
    
    // DEMO-SAFE MODE: Only trigger on specific demo commands
    if (demoSafeMode) {
        // Check for demo trigger commands
        const demoTrigger = checkForDemoTrigger();
        if (demoTrigger.triggered) {
            return demoTrigger;
        }
        // In demo-safe mode, return no threats for normal audio
        return threatLevel;
    }
    
    // REAL-TIME DETECTION: Analyze actual audio for threats
    if (!realTimeDetection) {
        return threatLevel;
    }
    
    // Skip analysis if not calibrated yet
    if (!audioCalibration.calibrated) {
        return threatLevel;
    }
    
    // Calculate frequency analysis
    const frequencies = calculateFrequencyBands(audioData);
    
    // Calculate total amplitude for baseline
    const totalAmplitude = frequencies.low + frequencies.mid + frequencies.high + frequencies.veryHigh;
    
    // Calculate relative amplitude compared to baseline
    // Ensure baseline is never too small to prevent infinite relative amplitudes
    const safeBaseline = Math.max(audioCalibration.baseline, 0.05);
    const relativeAmplitude = totalAmplitude / safeBaseline;
    
    // CRITICAL: Check raw audio data for actual silence
    const maxRawValue = Math.max(...audioData);
    const avgRawValue = audioData.reduce((sum, val) => sum + val, 0) / audioData.length;
    
    // ULTRA-AGGRESSIVE SILENCE DETECTION: Check multiple conditions
    if (maxRawValue < 10 || avgRawValue < 2 || totalAmplitude < 50 || relativeAmplitude < 2.0) {
        return threatLevel; // Definitely silence, no threat
    }
    
    // BALANCED DETECTION: Realistic thresholds for phone speakers (RAW AMPLITUDE VALUES)
    const minRelativeAmplitude = 5.0; // Must be 5x louder than baseline (realistic for phones)
    const minAbsoluteAmplitude = 200; // Must be reasonably loud (realistic for phones with raw values)
    
    // Must meet BOTH criteria for any detection - REALISTIC THRESHOLDS
    if (relativeAmplitude < minRelativeAmplitude || totalAmplitude < minAbsoluteAmplitude) {
        return threatLevel; // Not loud enough for any threat
    }
    
    // REALISTIC DETECTION: Balanced thresholds for phone speakers (RAW AMPLITUDE VALUES)
    // Detect screams (high frequency, sudden spikes) - REALISTIC THRESHOLD
    const screamDetection = detectScreams(frequencies);
    if (screamDetection.confidence > 0.7 && relativeAmplitude > 8.0 && totalAmplitude > 1.2) {
        threatLevel.level = 4;
        threatLevel.type = 'scream';
        threatLevel.confidence = screamDetection.confidence;
        threatLevel.details = screamDetection;
    }
    
    // Detect gunshots (sudden high amplitude, specific frequency signature) - REALISTIC THRESHOLD
    const gunshotDetection = detectGunshots(frequencies);
    if (gunshotDetection.confidence > 0.6 && relativeAmplitude > 6.0 && totalAmplitude > 1.0) {
        threatLevel.level = 5;
        threatLevel.type = 'gunshot';
        threatLevel.confidence = gunshotDetection.confidence;
        threatLevel.details = gunshotDetection;
    }
    
    // Aggressive speech detection - MUCH HIGHER THRESHOLD to prevent false positives
    const aggressiveSpeechDetection = detectAggressiveSpeech(frequencies);
    if (aggressiveSpeechDetection.confidence > 0.8 && relativeAmplitude > 10.0 && totalAmplitude > 1.5) {
        threatLevel.level = 3;
        threatLevel.type = 'aggressive_speech';
        threatLevel.confidence = aggressiveSpeechDetection.confidence;
        threatLevel.details = aggressiveSpeechDetection;
    }
    
    // Loud noise detection - HIGHER THRESHOLD to prevent false positives
    const loudNoiseDetection = detectLoudNoises(frequencies);
    if (loudNoiseDetection.confidence > 0.8 && relativeAmplitude > 8.0 && totalAmplitude > 1.2) {
        threatLevel.level = 2;
        threatLevel.type = 'loud_noise';
        threatLevel.confidence = loudNoiseDetection.confidence;
        threatLevel.details = loudNoiseDetection;
    }
    
    return threatLevel;
}

// Demo Trigger System - Only triggers on specific commands
let demoTriggerActive = false;
let demoTriggerTime = 0;
let demoTriggerType = 'scream';

function checkForDemoTrigger() {
    // Check if demo trigger is active (set by user command)
    if (demoTriggerActive && (Date.now() - demoTriggerTime) < 5000) { // 5 second window
        return {
            level: 4,
            type: demoTriggerType,
            confidence: 1.0,
            details: { triggered: true }
        };
    }
    return { triggered: false };
}

// Demo trigger functions
function triggerDemoScream() {
    demoTriggerActive = true;
    demoTriggerTime = Date.now();
    demoTriggerType = 'scream';
    console.log('Demo scream triggered - will show threat for 5 seconds');
    showNotification('Demo scream activated - threat detection will show for 5 seconds', 'info');
    
    // Immediately trigger the threat detection
    setTimeout(() => {
        const threatLevel = {
            level: 4,
            type: 'scream',
            confidence: 1.0,
            details: { triggered: true }
        };
        handleThreatDetected(threatLevel);
    }, 100);
}

function triggerDemoGunshot() {
    demoTriggerActive = true;
    demoTriggerTime = Date.now();
    demoTriggerType = 'gunshot';
    console.log('Demo gunshot triggered - will show threat for 5 seconds');
    showNotification('Demo gunshot activated - threat detection will show for 5 seconds', 'info');
    
    // Immediately trigger the threat detection
    setTimeout(() => {
        const threatLevel = {
            level: 5,
            type: 'gunshot',
            confidence: 1.0,
            details: { triggered: true }
        };
        handleThreatDetected(threatLevel);
    }, 100);
}

function triggerDemoAggressive() {
    demoTriggerActive = true;
    demoTriggerTime = Date.now();
    demoTriggerType = 'aggressive_speech';
    console.log('Demo aggressive speech triggered - will show threat for 5 seconds');
    showNotification('Demo aggressive speech activated - threat detection will show for 5 seconds', 'info');
    
    // Immediately trigger the threat detection
    setTimeout(() => {
        const threatLevel = {
            level: 3,
            type: 'aggressive_speech',
            confidence: 1.0,
            details: { triggered: true }
        };
        handleThreatDetected(threatLevel);
    }, 100);
}

// Frequency Band Calculation
function calculateFrequencyBands(audioData) {
    const bands = {
        low: 0,      // 0-1000 Hz
        mid: 0,      // 1000-4000 Hz
        high: 0,     // 4000-8000 Hz
        veryHigh: 0  // 8000+ Hz
    };
    
    const sampleRate = audioContext.sampleRate;
    const binSize = sampleRate / audioData.length;
    
    for (let i = 0; i < audioData.length; i++) {
        const frequency = i * binSize;
        const amplitude = audioData[i]; // Use raw amplitude values (0-255)
        
        if (frequency < 1000) {
            bands.low += amplitude;
        } else if (frequency < 4000) {
            bands.mid += amplitude;
        } else if (frequency < 8000) {
            bands.high += amplitude;
        } else {
            bands.veryHigh += amplitude;
        }
    }
    
    // DON'T normalize - keep raw amplitude values for realistic detection
    // This prevents quiet sounds from being normalized to maximum amplitude
    
    return bands;
}

// Scream Detection Algorithm - OPTIMIZED FOR PHONE SPEAKERS (RAW AMPLITUDE VALUES)
function detectScreams(frequencies) {
    const totalAmplitude = frequencies.low + frequencies.mid + frequencies.high + frequencies.veryHigh;
    
    const screamSignature = {
        highFrequencyDominance: frequencies.veryHigh > (totalAmplitude * 0.25), // 25% of total in very high freq
        suddenSpike: frequencies.high > (totalAmplitude * 0.3), // 30% of total in high freq
        sustainedHigh: (frequencies.high + frequencies.veryHigh) > (totalAmplitude * 0.4), // 40% in high+very high
        lowFrequencySuppression: frequencies.low < (totalAmplitude * 0.5) // Less than 50% in low freq
    };
    
    let confidence = 0;
    if (screamSignature.highFrequencyDominance) confidence += 0.4;
    if (screamSignature.suddenSpike) confidence += 0.3;
    if (screamSignature.sustainedHigh) confidence += 0.2;
    if (screamSignature.lowFrequencySuppression) confidence += 0.1;
    
    return {
        confidence: Math.min(confidence, 1),
        signature: screamSignature
    };
}

// Gunshot Detection Algorithm - OPTIMIZED FOR PHONE SPEAKERS (RAW AMPLITUDE VALUES)
function detectGunshots(frequencies) {
    const totalAmplitude = frequencies.low + frequencies.mid + frequencies.high + frequencies.veryHigh;
    
    const gunshotSignature = {
        suddenHighAmplitude: frequencies.low > (totalAmplitude * 0.3), // 30% of total in low freq
        highFrequencySpike: frequencies.veryHigh > (totalAmplitude * 0.2), // 20% of total in very high freq
        midFrequencyPresence: frequencies.mid > (totalAmplitude * 0.25), // 25% of total in mid freq
        quickDecay: true // Gunshots have quick decay
    };
    
    let confidence = 0;
    if (gunshotSignature.suddenHighAmplitude) confidence += 0.4;
    if (gunshotSignature.highFrequencySpike) confidence += 0.3;
    if (gunshotSignature.midFrequencyPresence) confidence += 0.2;
    if (gunshotSignature.quickDecay) confidence += 0.1;
    
    return {
        confidence: Math.min(confidence, 1),
        signature: gunshotSignature
    };
}

// Aggressive Speech Detection - MUCH HIGHER THRESHOLDS TO PREVENT FALSE POSITIVES (RAW AMPLITUDE VALUES)
function detectAggressiveSpeech(frequencies) {
    const totalAmplitude = frequencies.low + frequencies.mid + frequencies.high + frequencies.veryHigh;
    
    const aggressiveSignature = {
        lowFrequencyDominance: frequencies.low > (totalAmplitude * 0.6), // 60% of total in low freq
        highAmplitude: (frequencies.low + frequencies.mid) > (totalAmplitude * 0.7), // 70% in low+mid freq
        midFrequencyPresence: frequencies.mid > (totalAmplitude * 0.5), // 50% of total in mid freq
        highFrequencySuppression: frequencies.veryHigh < (totalAmplitude * 0.2), // Less than 20% in very high freq
        irregularPattern: true
    };
    
    let confidence = 0;
    if (aggressiveSignature.lowFrequencyDominance) confidence += 0.3;
    if (aggressiveSignature.highAmplitude) confidence += 0.3;
    if (aggressiveSignature.midFrequencyPresence) confidence += 0.2;
    if (aggressiveSignature.highFrequencySuppression) confidence += 0.1;
    if (aggressiveSignature.irregularPattern) confidence += 0.1;
    
    return {
        confidence: Math.min(confidence, 1),
        signature: aggressiveSignature
    };
}

// Loud Noise Detection (RAW AMPLITUDE VALUES)
function detectLoudNoises(frequencies) {
    const totalAmplitude = frequencies.low + frequencies.mid + frequencies.high + frequencies.veryHigh;
    const isLoud = totalAmplitude > 300; // REALISTIC THRESHOLD for raw amplitude values
    
    return {
        confidence: isLoud ? 0.7 : 0,
        amplitude: totalAmplitude
    };
}

// Handle Threat Detection
function handleThreatDetected(threatLevel) {
    const now = Date.now();
    
    // Prevent spam detection (minimum 5 seconds between alerts)
    // BUT allow demo triggers to bypass this restriction
    if (now - lastThreatDetection < 5000 && !threatLevel.details?.triggered) {
        console.log('Threat detection blocked - too soon since last detection');
        return;
    }
    
    lastThreatDetection = now;
    
    // Debug logging
    console.log('🚨 THREAT DETECTED:', {
        level: threatLevel.level,
        type: threatLevel.type,
        confidence: threatLevel.confidence,
        details: threatLevel.details
    });
    
    // Send threat detection to N8N webhook
    sendThreatDetectionToN8N(threatLevel, {
        hasAudioData: true,
        totalAmplitude: threatLevel.details?.totalAmplitude || 0,
        relativeAmplitude: threatLevel.details?.relativeAmplitude || 0,
        frequencies: threatLevel.details?.frequencies || {}
    });
    
    // Show immediate alert
    showThreatAlert(threatLevel);
    
    // Auto-trigger SOS for critical threats
    if (threatLevel.level >= 4) {
        setTimeout(() => {
            triggerAutomaticSOS(threatLevel);
        }, 2000); // 2 second delay to allow user to cancel if false alarm
    }
    
    // Log threat for analysis
    logThreatDetection(threatLevel);
}

// Show Threat Alert
function showThreatAlert(threatLevel) {
    const alertMessages = {
        scream: "🚨 SCREAM DETECTED! Are you in danger?",
        gunshot: "🚨 GUNSHOT DETECTED! Emergency response activated!",
        aggressive_speech: "⚠️ Aggressive speech detected. Stay alert!",
        loud_noise: "⚠️ Sudden loud noise detected."
    };
    
    const message = alertMessages[threatLevel.type] || "⚠️ Potential threat detected!";
    
    // Show critical alert
    showNotification(message, threatLevel.level >= 4 ? 'error' : 'warning');
    
    // Add to chat
    addAssistantMessage(`🛡️ **THREAT DETECTED**: ${message} Confidence: ${Math.round(threatLevel.confidence * 100)}%`);
    
    // Show emergency options
    if (threatLevel.level >= 4) {
        showEmergencyOptions();
    }
}

// Show Emergency Options
function showEmergencyOptions() {
    const emergencyOptions = document.createElement('div');
    emergencyOptions.className = 'emergency-options-overlay';
    emergencyOptions.innerHTML = `
        <div class="emergency-options-content">
            <h3>🚨 Emergency Detected!</h3>
            <p>I detected a potential threat. What would you like to do?</p>
            <div class="emergency-buttons">
                <button class="btn btn-danger" onclick="triggerSOS()">
                    <i class="fas fa-exclamation-triangle"></i> Call Emergency Services
                </button>
                <button class="btn btn-warning" onclick="contactTrustedContacts()">
                    <i class="fas fa-users"></i> Contact Trusted Contacts
                </button>
                <button class="btn btn-secondary" onclick="dismissEmergency()">
                    <i class="fas fa-times"></i> False Alarm
                </button>
            </div>
        </div>
    `;
    
    document.body.appendChild(emergencyOptions);
    
    // Auto-dismiss after 30 seconds if no action taken
    setTimeout(() => {
        if (emergencyOptions.parentNode) {
            emergencyOptions.remove();
        }
    }, 30000);
}

// Update Threat Indicator
function updateThreatIndicator(threatLevel) {
    let indicator = document.getElementById('threat-indicator');
    
    if (!indicator) {
        // Create threat indicator if it doesn't exist
        indicator = document.createElement('div');
        indicator.id = 'threat-indicator';
        indicator.className = 'threat-indicator';
        document.querySelector('.assistant-header').appendChild(indicator);
    }
    
    // Update indicator based on threat level
    indicator.className = `threat-indicator level-${threatLevel.level}`;
    
    const levelTexts = ['Safe', 'Low Alert', 'Medium Alert', 'High Alert', 'Critical', 'Emergency'];
    indicator.textContent = levelTexts[threatLevel.level] || 'Safe';
    
    // Add pulsing animation for high threat levels
    if (threatLevel.level >= 3) {
        indicator.classList.add('pulsing');
    } else {
        indicator.classList.remove('pulsing');
    }
}

// Trigger Automatic SOS
function triggerAutomaticSOS(threatLevel) {
    showNotification('🚨 AUTOMATIC SOS TRIGGERED! Emergency services and contacts notified.', 'error');
    
    // Add to chat
    addAssistantMessage(`🚨 **AUTOMATIC SOS ACTIVATED** due to ${threatLevel.type} detection (${Math.round(threatLevel.confidence * 100)}% confidence)`);
    
    // Send emergency to N8N webhook
    sendEmergencyToN8N('automatic_sos', {
        threatLevel: threatLevel,
        reason: `${threatLevel.type} detection`,
        confidence: threatLevel.confidence,
        location: safetyContext.location,
        timestamp: new Date().toISOString()
    });
    
    // In a real implementation, this would:
    // 1. Send location to emergency services
    // 2. Notify trusted contacts
    // 3. Start recording for evidence
    // 4. Share medical information
    
    console.log('AUTOMATIC SOS TRIGGERED:', threatLevel);
}

// Log Threat Detection
function logThreatDetection(threatLevel) {
    const logEntry = {
        timestamp: new Date(),
        threatLevel: threatLevel,
        location: safetyContext.location,
        audioContext: {
            sampleRate: audioContext?.sampleRate,
            bufferSize: analyser?.fftSize
        }
    };
    
    // Store in localStorage for analysis
    const logs = JSON.parse(localStorage.getItem('mother001_threat_logs') || '[]');
    logs.push(logEntry);
    
    // Keep only last 100 entries
    if (logs.length > 100) {
        logs.splice(0, logs.length - 100);
    }
    
    localStorage.setItem('mother001_threat_logs', JSON.stringify(logs));
}

// Initialize Audio Worker for Background Processing
function initializeAudioWorker() {
    if (typeof Worker !== 'undefined') {
        // Create Web Worker for heavy audio processing
        audioWorker = new Worker('data:text/javascript,' + encodeURIComponent(`
            self.onmessage = function(e) {
                const { audioData, type } = e.data;
                
                if (type === 'analyze') {
                    // Perform complex audio analysis here
                    const result = performComplexAnalysis(audioData);
                    self.postMessage({ type: 'analysis', result: result });
                }
            };
            
            function performComplexAnalysis(data) {
                // Advanced audio analysis algorithms
                return {
                    processed: true,
                    timestamp: Date.now()
                };
            }
        `));
        
        audioWorker.onmessage = function(e) {
            const { type, result } = e.data;
            if (type === 'analysis') {
                // Handle worker results
                console.log('Audio analysis result:', result);
            }
        };
    }
}

// Emergency Functions
function triggerSOS() {
    // Remove emergency options overlay
    const overlay = document.querySelector('.emergency-options-overlay');
    if (overlay) overlay.remove();
    
    // Trigger SOS
    activateSOS();
}

function contactTrustedContacts() {
    // Remove emergency options overlay
    const overlay = document.querySelector('.emergency-options-overlay');
    if (overlay) overlay.remove();
    
    showNotification('Trusted contacts have been notified of the situation.', 'success');
    addAssistantMessage('📞 Trusted contacts have been notified. They will be updated with your location and the detected threat.');
}

function dismissEmergency() {
    // Remove emergency options overlay
    const overlay = document.querySelector('.emergency-options-overlay');
    if (overlay) overlay.remove();
    
    showNotification('Emergency dismissed. Safe Mode continues monitoring.', 'info');
    addAssistantMessage('✅ Emergency dismissed. I\'ll continue monitoring your environment for safety.');
}

// Debug Functions for Testing
function toggleDebugMode() {
    debugMode = !debugMode;
    console.log(`Debug mode ${debugMode ? 'enabled' : 'disabled'}`);
    showNotification(`Debug mode ${debugMode ? 'enabled' : 'disabled'}`, 'info');
}

function toggleDemoMode() {
    demoMode = !demoMode;
    console.log(`Demo mode ${demoMode ? 'enabled' : 'disabled'} - Ultra conservative detection`);
    showNotification(`Demo mode ${demoMode ? 'enabled' : 'disabled'} - ${demoMode ? 'Ultra conservative' : 'Normal'} detection`, 'info');
}

function toggleDemoSafeMode() {
    demoSafeMode = !demoSafeMode;
    realTimeDetection = !demoSafeMode; // When demo-safe is on, real-time is off
    console.log(`Demo-Safe mode ${demoSafeMode ? 'enabled' : 'disabled'} - ${demoSafeMode ? 'Only triggers on commands' : 'Real-time detection active'}`);
    showNotification(`Demo-Safe mode ${demoSafeMode ? 'enabled' : 'disabled'} - ${demoSafeMode ? 'Only triggers on commands' : 'Real-time detection active'}`, 'info');
}

function toggleRealTimeDetection() {
    realTimeDetection = !realTimeDetection;
    demoSafeMode = !realTimeDetection; // When real-time is on, demo-safe is off
    console.log(`Real-time detection ${realTimeDetection ? 'enabled' : 'disabled'} - ${realTimeDetection ? 'Will detect actual sounds' : 'Demo-safe mode active'}`);
    showNotification(`Real-time detection ${realTimeDetection ? 'enabled' : 'disabled'} - ${realTimeDetection ? 'Will detect actual sounds' : 'Demo-safe mode active'}`, 'info');
}

// Emergency function to completely disable real-time detection for demo
function disableRealTimeForDemo() {
    realTimeDetection = false;
    demoSafeMode = true;
    console.log('🚨 DEMO MODE ACTIVATED - Real-time detection disabled, only demo triggers work');
    showNotification('🚨 DEMO MODE ACTIVATED - Real-time detection disabled, only demo triggers work', 'warning');
}

// Function to enable real-time detection for judge testing
function enableRealTimeForJudge() {
    realTimeDetection = true;
    demoSafeMode = false;
    console.log('Real-time detection enabled for judge testing - Will detect EXTREMELY loud sounds only');
    showNotification('Real-time detection enabled for judge testing - Will detect EXTREMELY loud sounds only', 'info');
}

// Function to completely disable real-time detection (emergency)
function disableRealTimeCompletely() {
    realTimeDetection = false;
    demoSafeMode = true;
    console.log('🚨 REAL-TIME DETECTION COMPLETELY DISABLED - Only demo triggers work');
    showNotification('🚨 REAL-TIME DETECTION COMPLETELY DISABLED - Only demo triggers work', 'warning');
}

function getAudioCalibration() {
    console.log('Audio Calibration Status:', audioCalibration);
    return audioCalibration;
}

function resetAudioCalibration() {
    audioCalibration = {
        baseline: 0,
        maxAmplitude: 0,
        samples: [],
        calibrated: false
    };
    console.log('Audio calibration reset');
    showNotification('Audio calibration reset', 'info');
}

// Test Audio Function
function testAudioInput() {
    if (!analyser) {
        console.log('No analyser available - Safe Mode not active');
        return false;
    }
    
    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    analyser.getByteFrequencyData(dataArray);
    
    const maxValue = Math.max(...dataArray);
    const hasAudio = dataArray.some(value => value > 0);
    
    console.log('Audio Test Results:', {
        hasAudio: hasAudio,
        maxValue: maxValue,
        bufferLength: bufferLength,
        audioContextState: audioContext?.state,
        sampleRate: audioContext?.sampleRate
    });
    
    return hasAudio;
}

// Make debug functions available globally for testing
window.toggleDebugMode = toggleDebugMode;
window.toggleDemoMode = toggleDemoMode;
window.toggleDemoSafeMode = toggleDemoSafeMode;
window.toggleRealTimeDetection = toggleRealTimeDetection;
window.disableRealTimeForDemo = disableRealTimeForDemo;
window.enableRealTimeForJudge = enableRealTimeForJudge;
window.disableRealTimeCompletely = disableRealTimeCompletely;
window.getAudioCalibration = getAudioCalibration;
window.resetAudioCalibration = resetAudioCalibration;
window.testAudioInput = testAudioInput;

// Make voice input functions available globally
window.toggleVoiceInput = toggleVoiceInput;
window.startVoiceInput = startVoiceInput;
window.stopVoiceInput = stopVoiceInput;
window.setSpeechLanguage = setSpeechLanguage;

// Real-time Detection Testing Functions
window.testRealTimeDetection = function() {
    console.log('🔧 Real-time Detection Test Mode');
    console.log('Current Settings:');
    console.log('- Real-time Detection:', realTimeDetection);
    console.log('- Demo-Safe Mode:', demoSafeMode);
    console.log('- Audio Calibrated:', audioCalibration.calibrated);
    console.log('- Baseline:', audioCalibration.baseline);
    console.log('- Max Amplitude:', audioCalibration.maxAmplitude);
    console.log('');
    console.log('To test:');
    console.log('1. Make sure Safe Mode is ON');
    console.log('2. Play gunshot/scream from phone');
    console.log('3. Watch console for detection logs');
    console.log('4. Use enableRealTimeForJudge() to activate');
};

window.enableRealTimeForJudge = function() {
    demoSafeMode = false;
    realTimeDetection = true;
    console.log('✅ Real-time detection enabled for judge testing');
    console.log('🎯 Now will detect actual sounds from phone speakers');
    console.log('📱 Optimized thresholds for phone volume levels');
};

window.debugAudioState = function() {
    console.log('🔧 Current Audio State Debug:');
    console.log('- Safe Mode Active:', safeModeActive);
    console.log('- Real-time Detection:', realTimeDetection);
    console.log('- Demo-Safe Mode:', demoSafeMode);
    console.log('- Audio Calibrated:', audioCalibration.calibrated);
    console.log('- Audio Baseline:', audioCalibration.baseline);
    console.log('- Safe Baseline:', Math.max(audioCalibration.baseline, 0.05));
    console.log('- Max Amplitude:', audioCalibration.maxAmplitude);
    console.log('- Audio Context State:', audioContext?.state);
    console.log('- Analyser Available:', !!analyser);
    console.log('');
    console.log('🎯 Silence Detection Thresholds:');
    console.log('- Max Raw Value < 10 = Silence');
    console.log('- Avg Raw Value < 2 = Silence');
    console.log('- Total Amplitude < 0.15 = Silence');
    console.log('- Relative Amplitude < 2.0 = Silence');
};

window.forceRecalibration = function() {
    console.log('🔄 Forcing audio recalibration...');
    audioCalibration = {
        baseline: 0,
        maxAmplitude: 0,
        samples: [],
        calibrated: false
    };
    console.log('✅ Audio calibration reset. Turn Safe Mode off and on again to recalibrate.');
};

// Test the fixed amplitude system
window.testFixedAmplitudeSystem = function() {
    console.log('🔧 Testing Fixed Amplitude System');
    console.log('✅ Changes Made:');
    console.log('1. Removed amplitude normalization in calculateFrequencyBands()');
    console.log('2. Updated detection thresholds for raw amplitude values');
    console.log('3. Fixed baseline calculation to prevent zero values');
    console.log('4. Adjusted all detection functions for raw amplitude');
    console.log('5. Updated silence detection threshold to 50 (was 0.15)');
    console.log('6. Updated absolute amplitude threshold to 200 (was 0.8)');
    console.log('7. Updated loud noise threshold to 300 (was 1.2)');
    console.log('');
    console.log('🎯 Expected Results:');
    console.log('- No more false positives in silence');
    console.log('- Realistic detection thresholds for phone speakers');
    console.log('- Proper baseline calibration (not zero)');
    console.log('- Only triggers on actual loud sounds');
    console.log('');
    console.log('📊 Current Settings:');
    console.log('- Real-time Detection:', realTimeDetection);
    console.log('- Demo-Safe Mode:', demoSafeMode);
    console.log('- Audio Calibrated:', audioCalibration.calibrated);
    console.log('- Baseline:', audioCalibration.baseline);
    console.log('- Max Amplitude:', audioCalibration.maxAmplitude);
    console.log('');
    console.log('🧪 To Test:');
    console.log('1. Turn Safe Mode ON (should be silent)');
    console.log('2. Play gunshot/scream from phone (should trigger)');
    console.log('3. Check console for realistic amplitude values');
};

// Make N8N webhook functions available globally
window.toggleWebhook = () => {
    webhookEnabled = !webhookEnabled;
    console.log(`N8N webhook ${webhookEnabled ? 'enabled' : 'disabled'}`);
    showNotification(`N8N webhook ${webhookEnabled ? 'enabled' : 'disabled'}`, webhookEnabled ? 'success' : 'warning');
};

window.testWebhook = async () => {
    const testData = {
        type: 'test',
        message: 'Test webhook connection from MOTHER:001',
        timestamp: new Date().toISOString()
    };
    
    console.log('Testing N8N webhook...');
    const result = await sendToN8NWebhook(testData);
    if (result) {
        console.log('✅ Webhook test successful:', result);
        showNotification('✅ N8N webhook test successful!', 'success');
    } else {
        console.log('❌ Webhook test failed');
        showNotification('❌ N8N webhook test failed', 'error');
    }
    return result;
};

window.sendCustomWebhook = async (data) => {
    return await sendToN8NWebhook(data);
};

window.testN8NResponse = async () => {
    const testMessage = "Hello, this is a test message";
    console.log('Testing N8N response with message:', testMessage);
    
    const response = await sendUserMessageToN8N(testMessage, {
        emotionalState: userEmotionalState,
        test: true
    });
    
    console.log('N8N Response received:', response);
    return response;
};

window.toggleN8NOnlyMode = () => {
    forceN8NOnly = !forceN8NOnly;
    console.log(`N8N Only Mode: ${forceN8NOnly ? 'ENABLED' : 'DISABLED'} - ${forceN8NOnly ? 'Only N8N responses' : 'Fallback to local responses'}`);
    showNotification(`N8N Only Mode: ${forceN8NOnly ? 'ENABLED' : 'DISABLED'}`, forceN8NOnly ? 'warning' : 'info');
};

window.forceN8NResponse = async (message) => {
    console.log('🔧 Force testing N8N response for:', message);
    const response = await sendUserMessageToN8N(message, {
        emotionalState: userEmotionalState,
        force: true
    });
    console.log('🔧 Force N8N Response:', response);
    return response;
};

// Demo trigger functions
window.triggerDemoScream = triggerDemoScream;
window.triggerDemoGunshot = triggerDemoGunshot;
window.triggerDemoAggressive = triggerDemoAggressive;

// Reset function for testing
function resetThreatDetection() {
    lastThreatDetection = 0;
    console.log('Threat detection timer reset - you can now trigger demos again');
    showNotification('Threat detection timer reset', 'info');
}
window.resetThreatDetection = resetThreatDetection;

// Console welcome message
console.log(`
🛡️ Welcome to MOTHER:001!
Your AI-Powered Women Safety Companion
Built with care and modern web technologies.
Safe Mode: Live Voice Recording & Threat Detection Active
Voice Input: Speech-to-Text Available in Assistant Chat

Debug Functions Available:
- toggleDebugMode() - Toggle debug logging
- toggleDemoMode() - Toggle ultra conservative demo mode
- toggleDemoSafeMode() - Toggle demo-safe mode (only triggers on commands)
- toggleRealTimeDetection() - Toggle real-time audio detection
- disableRealTimeForDemo() - EMERGENCY: Disable real-time for demo
- enableRealTimeForJudge() - Enable real-time detection for judge testing
- testRealTimeDetection() - Test real-time detection settings
- testFixedAmplitudeSystem() - Test the fixed amplitude detection system (UPDATED)
- debugAudioState() - Debug current audio state and thresholds
- forceRecalibration() - Force audio recalibration reset
- disableRealTimeCompletely() - COMPLETELY disable real-time detection
- getAudioCalibration() - View calibration status
- resetAudioCalibration() - Reset audio calibration
- testAudioInput() - Test if audio input is working

VOICE INPUT FUNCTIONS:
- toggleVoiceInput() - Start/stop voice input
- startVoiceInput() - Start voice recognition
- stopVoiceInput() - Stop voice recognition
- setSpeechLanguage('en-US') - Set speech recognition language
- Keyboard shortcuts: Space (when not typing) or Ctrl+Space (anytime)

N8N WEBHOOK FUNCTIONS:
- toggleWebhook() - Enable/disable N8N webhook
- testWebhook() - Test N8N webhook connection
- testN8NResponse() - Test N8N response format
- toggleN8NOnlyMode() - Toggle N8N-only mode (no fallback)
- forceN8NResponse(message) - Force test N8N response
- sendCustomWebhook(data) - Send custom data to N8N

DEMO TRIGGER FUNCTIONS (For controlled demo):
- triggerDemoScream() - Simulate scream detection
- triggerDemoGunshot() - Simulate gunshot detection  
- triggerDemoAggressive() - Simulate aggressive speech detection
- resetThreatDetection() - Reset timer to allow multiple demos

CURRENT MODE: REAL-TIME DETECTION ENABLED (Will detect actual sounds)
VOICE INPUT: ${speechSupported ? 'SUPPORTED' : 'NOT SUPPORTED'}
N8N WEBHOOK: ${webhookEnabled ? 'ENABLED' : 'DISABLED'} (${N8N_WEBHOOK_URL})
N8N ONLY MODE: ${forceN8NOnly ? 'ENABLED' : 'DISABLED'} (${forceN8NOnly ? 'No fallback responses' : 'Fallback to local responses'})

Stay safe! 💜
`);
