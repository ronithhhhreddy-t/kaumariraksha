# MOTHER:001 - AI-Powered Women Safety Companion

A comprehensive women safety application built with modern web technologies, featuring AI-powered sentiment analysis, real-time safety mapping, and emergency response systems.

## 🛡️ Features

### 1. Microjournal (AI-Powered Safety Journal)
- **Quick Logging**: Write or speak about your feelings and surroundings
- **Mood Selection**: Choose from Safe, Unsafe, or Danger levels
- **Severity Rating**: 1-5 scale for situation assessment
- **AI Sentiment Analysis**: Automatic safety level detection
- **Anonymous Mode**: Privacy protection for sensitive reports
- **Local Storage**: Entries saved securely on your device

### 2. Cluster Heatmap (Crowdsourced Safety Map)
- **Interactive Map**: Visual representation of safety reports
- **Color-Coded Areas**: Green (safe), Orange (unsafe), Red (danger)
- **Time-Aware Data**: Reports fade over time for accuracy
- **Real-Time Alerts**: Notifications for nearby unsafe areas
- **Filter Options**: View all reports, recent reports, or unsafe areas only

### 3. MOTHER:001 Assistant (Emotional & Situational Support)
- **AI Chat Interface**: 24/7 emotional support and guidance
- **Contextual Responses**: Intelligent responses based on your situation
- **Safe Mode**: Live voice recording with real-time threat detection
- **Voice Interaction**: Text and voice communication support
- **Stress Detection**: AI-powered emotional state analysis
- **Threat Detection**: Automatic detection of screams, gunshots, and aggressive speech
- **Emergency Integration**: Automatic SOS activation for critical threats

### 4. SOS Button (Emergency Response)
- **One-Touch Emergency**: Press and hold for 3 seconds to activate
- **Silent SOS**: Decoy PIN for discreet emergency activation
- **Voice SOS**: Voice command activation ("Help me")
- **Location Sharing**: Automatic GPS location sharing
- **Contact Notification**: Alert trusted contacts and authorities
- **Medical Information**: Share basic medical details in emergencies

## 🚀 Getting Started

### Prerequisites
- Modern web browser (Chrome, Firefox, Safari, Edge)
- Node.js (for development server)

### Installation

1. Clone or download this repository
2. Install dependencies:
   ```bash
   npm install
   ```

### Running the Application

Start the development server:
   ```bash
npm start
   ```

Or use the dev command for live reloading:
   ```bash
npm run dev
```

The application will open in your browser at `http://localhost:3000`

### 🛡️ Safe Mode Usage

**Important**: Safe Mode requires HTTPS and microphone permissions for security reasons.

1. **Activation**:
   - Navigate to the Assistant page
   - Click the "Safe Mode" button
   - Grant microphone permissions when prompted

2. **Monitoring**:
   - Real-time audio analysis begins automatically
   - Threat indicator shows current safety level
   - Visual feedback with color-coded alerts

3. **Threat Detection**:
   - **Level 0**: Safe (no indicator shown)
   - **Level 1-2**: Low/Medium alerts (orange/red indicator)
   - **Level 3**: High alert (emergency options appear)
   - **Level 4-5**: Critical/Emergency (automatic SOS activation)

4. **Emergency Response**:
   - Critical threats trigger automatic SOS after 2-second delay
   - Emergency options overlay provides immediate actions
   - False alarm option available for user control

## 📁 Project Structure

```
MOTHER001/
├── index.html              # Main application HTML
├── styles.css              # Base styles and navigation
├── mother001-styles.css    # App-specific styles
├── script.js               # Complete application logic
├── package.json            # Project configuration
├── favicon.ico             # App icon
└── README.md              # This file
```

## 🎨 Design Features

- **Professional Safety Theme**: Red and warm color palette for trust and urgency
- **Responsive Design**: Works perfectly on desktop, tablet, and mobile
- **Accessibility**: Built with accessibility best practices
- **Smooth Animations**: Professional transitions and micro-interactions
- **Modern UI/UX**: Clean, intuitive interface following safety app conventions

## 🔧 Technical Implementation

### Frontend Technologies
- **HTML5**: Semantic structure with accessibility features
- **CSS3**: Modern styling with Flexbox and Grid layouts
- **Vanilla JavaScript**: No frameworks for maximum performance
- **Web Audio API**: Real-time audio processing and threat detection
- **WebRTC MediaStream**: Microphone access and audio stream management
- **Web Workers**: Background audio processing for performance
- **Local Storage**: Secure data persistence
- **Geolocation API**: Location services for emergency features

### AI Features
- **Sentiment Analysis**: Keyword-based emotional state detection
- **Contextual Responses**: Intelligent chat responses
- **Safety Assessment**: Automatic risk level evaluation
- **Audio Threat Detection**: Real-time analysis of screams, gunshots, and aggressive speech
- **Frequency Analysis**: Multi-band audio processing for threat classification
- **Pattern Recognition**: Machine learning algorithms for sound signature detection

### Security & Privacy
- **Local Data Storage**: All data stored on user's device
- **Anonymous Mode**: Privacy protection for sensitive reports
- **Local Audio Processing**: All threat detection happens on your device
- **No Cloud Uploads**: Audio data never leaves your device
- **Secure Threat Logs**: Encrypted local storage of detection events
- **No External APIs**: Complete privacy and offline functionality

## 🌟 Key Benefits

1. **Immediate Safety**: Quick access to emergency features
2. **Community Support**: Crowdsourced safety information
3. **Emotional Support**: 24/7 AI companion for comfort
4. **Privacy First**: Local storage and anonymous options
5. **Easy to Use**: Intuitive interface for all ages
6. **Offline Capable**: Works without internet connection

## 🔮 Future Enhancements

- **Real Map Integration**: Google Maps or OpenStreetMap integration
- **Web Speech API**: Voice input and output capabilities
- **Push Notifications**: Real-time safety alerts
- **Social Features**: Trusted contact management
- **Gamification**: Safety Scout badges and rewards
- **Analytics**: Personal safety pattern insights

## 🛠️ Customization

### Colors and Branding
The app uses CSS custom properties for easy theming. Main colors are defined in the CSS files.

### Content and Features
- Edit HTML for content changes
- Modify JavaScript for feature enhancements
- Update CSS for styling modifications

## 📱 Browser Support

- Chrome 80+
- Firefox 75+
- Safari 13+
- Edge 80+

## 📄 License

MIT License - Feel free to use this project for your own safety applications.

## 🤝 Contributing

We welcome contributions to improve MOTHER:001! Please feel free to submit issues and enhancement requests.

## ⚠️ Important Note

This is a demonstration application. For production use, additional security measures, real emergency service integration, and comprehensive testing would be required.

---

**Stay Safe with MOTHER:001** 💜
