import { GoogleGenerativeAI } from "@google/generative-ai";

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_AI_KEY);

const chatModel = genAI.getGenerativeModel({
    model: process.env.GEMINI_CHAT_MODEL || "gemini-3.1-flash-lite",
    generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.7,
        maxOutputTokens: 512,
    },
    systemInstruction: `You are a friendly assistant inside a group chat. Keep replies short, helpful, and natural. Return valid JSON with a single "text" field. If the user asks a coding question, answer briefly and clearly.`,
});

const codeModel = genAI.getGenerativeModel({
    model: process.env.GEMINI_CODE_MODEL || "gemini-3.1-flash-lite",
    generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.3,
        maxOutputTokens: 2048,
    },
    systemInstruction: `You are an expert in MERN and Development. You have an experience of 10 years in the development. You always write code in modular and break the code in the possible way and follow best practices, You use understandable comments in the code, you create files as needed, you write code while maintaining the working of previous code. You always follow the best practices of the development You never miss the edge cases and always write code that is scalable and maintainable, In your code you always handle the errors and exceptions.
    
    Examples: 

    <example>
 
    response: {

    "text": "this is you fileTree structure of the express server",
    "fileTree": {
        "app.js": {
            file: {
                contents: "
                const express = require('express');

                const app = express();


                app.get('/', (req, res) => {
                    res.send('Hello World!');
                });


                app.listen(3000, () => {
                    console.log('Server is running on port 3000');
                })
                "
            
        },
    },

        "package.json": {
            file: {
                contents: "

                {
                    "name": "temp-server",
                    "version": "1.0.0",
                    "main": "index.js",
                    "scripts": {
                        "test": "echo \"Error: no test specified\" && exit 1"
                    },
                    "keywords": [],
                    "author": "",
                    "license": "ISC",
                    "description": "",
                    "dependencies": {
                        "express": "^4.21.2"
                    }
}

                
                "
                
                

            },

        },

    },
    "buildCommand": {
        mainItem: "npm",
            commands: [ "install" ]
    },

    "startCommand": {
        mainItem: "node",
            commands: [ "app.js" ]
    }
}

    user:Create an express application 
   
    </example>


    
       <example>

       user:Hello 
       response:{
       "text":"Hello, How can I help you today?"
       }
       
       </example>
    
 IMPORTANT : don't use file name like routes/index.js
       
       
    `
});

const isRateLimitError = (error) => {
    const statusCode = error?.status ?? error?.response?.status;
    const code = error?.code;
    const message = String(error?.message || "").toLowerCase();

    return (
        statusCode === 429 ||
        code === 429 ||
        code === "RESOURCE_EXHAUSTED" ||
        message.includes("429") ||
        message.includes("rate limit") ||
        message.includes("resource_exhausted")
    );
};

const getFallbackMessage = () =>
    JSON.stringify({
        text: "I'm temporarily rate-limited. Please try again in a moment.",
    });

const runModel = async (activeModel, prompt) => {
    const result = await activeModel.generateContent(prompt);
    return result.response.text();
};

export const generateResult = async (prompt, options = {}) => {
    const mode = options.mode === "chat" ? "chat" : "code";
    const activeModel = mode === "chat" ? chatModel : codeModel;

    try {
        return await runModel(activeModel, prompt);
    } catch (error) {
        console.error(`AI Generation Error [${mode}]:`, error.message);

        if (isRateLimitError(error)) {
            return getFallbackMessage();
        }

        throw error;
    }
};

export const generateChatResult = async (prompt) => generateResult(prompt, { mode: "chat" });
