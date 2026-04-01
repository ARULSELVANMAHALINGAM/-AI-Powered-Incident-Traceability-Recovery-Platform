const axios = require('axios');

// This simulates your "Real" Node.js website/backend
console.log("🚀 Real App Simulator started!");
console.log("Waiting 3 seconds to trigger a crash...");

setTimeout(async () => {
    console.log("💥 Oh no! A bug just happened in the checkout system!");
    
    // Create a fake stack trace from one of your real code files
    const fakeError = new Error("Invalid parsing structure");
    fakeError.name = "ValueError";
    fakeError.stack = `ValueError: Invalid parsing structure\n    at example_error_file.js:105\n    at runCheckout (checkout.js:42)`;

    console.log("📡 Sending crash report automatically to Hackathon Dashboard...");
    
    // Automatically report it!
    const errorLogText = `ERROR ${fakeError.name}: ${fakeError.message}\nat example_error_file.js:105\nservice: user-backend\ntimestamp: ${new Date().toISOString()}`;
    
    try {
        await axios.post('http://localhost:8000/parse-log', {
            log_text: errorLogText
        });
        console.log("✅ Incident successfully blasted to your Dashboard!");
        console.log("Check your React UI right now!!!");
    } catch (e) {
        console.error("Failed to connect to Dashboard API.", e.message);
    }
    
}, 3000);
