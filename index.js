import * as readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { MessagesAnnotation, StateGraph } from '@langchain/langgraph';
import { ChatGroq } from "@langchain/groq";
import dotenv from 'dotenv';
dotenv.config();


/**
 * Define node fuction (Agent's).
 * Build the Graph
 * complie and invoke the graph
**/

// Initialize the LLM
const model = new ChatGroq({
  model: "llama-3.3-70b-versatile",
  temperature: 0,
  apiKey: process.env.GROQ_API_KEY,
});

// Define Node Functions
async function callModel(state) {
    //call the llm using api's
    const response = await model.invoke(state.messages);
    return {messages:[response]};  //Ai message
}


// Build The Graph (The Agent's Logic)
const workFlow = new StateGraph(MessagesAnnotation)
    .addNode("Oneagent", callModel)  // Define agent node
    .addEdge("__start__", "Oneagent") // Define direction of flow (Start -> Agent)
    .addEdge("Oneagent", "__end__");  // Define direction of flow (Agent -> End)


// Compile the Graph
const app = workFlow.compile();


async function main() {
    const rl = readline.createInterface({ input, output });

    while (true) {
        const userInput = await rl.question('🤟: ');

        if (userInput.toLowerCase() === 'exit') {
            console.log('Exiting the chat. Goodbye!');
            rl.close();
            break;
        }

        // Invoke the Graph with user input
        const finalState = await app.invoke({
            messages: [{ role: 'user', content: userInput }]  //yahi hai MessageAnnotation ka use
        })

        console.log(`🤖: ${finalState.messages[finalState.messages.length - 1].content}`);
    }

    rl.close();
}

main();