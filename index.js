import * as readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { MessagesAnnotation, StateGraph, Command, MemorySaver } from '@langchain/langgraph';
import { ChatGroq } from "@langchain/groq";
import { TavilyClient } from "tavily";
import dotenv from 'dotenv';
import { threadId } from 'node:worker_threads';

dotenv.config();

// 🧠 Step 1 — Tavily API function
const tavily = new TavilyClient({
  apiKey: process.env.TAVILY_API_KEY,
});
/**
 * Define node fuction (Agent's).
 * Build the Graph
 * complie and invoke the graph
**/

const checkpointer = new MemorySaver();

// ✅ Web search function
async function webAi(state) {
  const query = state.query || state.messages?.[state.messages.length - 1]?.content;

  if (!query) {
    return { messages: [{ role: "assistant", content: "No query provided." }] };
  }

  const response = await tavily.search(query);

  if (!response?.results?.length) {
    return { messages: [{ role: "assistant", content: "No results found." }] };
  }

  const finalAnswer = response.results
    .slice(0, 3)
    .map(r => `🔹 ${r.title}\n${r.url}`)
    .join("\n");

  // ✅ Return a valid object
  return {
    messages: [
      { role: "assistant", content: `Here are the top results for "${query}":\n\n${finalAnswer}` }
    ],
  };
}


// Initialize the LLM
const model = new ChatGroq({
    model: "llama-3.3-70b-versatile",
    temperature: 0,
    apiKey: process.env.GROQ_API_KEY,
});

// Define Node Functions
// async function callModel(state) {
//     //call the llm using api's
//     const response = await model.invoke(state.messages);
//     return { messages: [response] };  //Ai message
// }

async function callModel(state) {
  const userMessage = state.messages[state.messages.length - 1].content.toLowerCase();

  // 🧭 Check if user query needs web search
  const searchTriggers = ["search", "latest", "current", "news", "today", "find", "trending"];
  const shouldSearch = searchTriggers.some(word => userMessage.includes(word));

  if (shouldSearch) {
    // 🧭 Move to webAgent node
    return new Command({
      goto: "webAgent",
      update: { query: userMessage }  // pass data to webAgent node
    });
  }

  // 🧠 Otherwise fallback to normal LLM
  const response = await model.invoke(state.messages);
  return { messages: [response] };
}


// Build The Graph (The Agent's Logic)
const workFlow = new StateGraph(MessagesAnnotation)
    .addNode("Oneagent", callModel, {ends:["webAgent", "__end__"]})  // Define agent node
    .addNode("webAgent",webAi, {ends:["__end__"]}) // Define web search node
    .addEdge("__start__", "Oneagent") // Define direction of flow (Start -> Agent)
    .addEdge("Oneagent", "__end__");  // Define direction of flow (Agent -> End)


// Compile the Graph
const app = workFlow.compile({checkpointer});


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
        },{configurable:{thread_id:"1"}})

        console.log(`🤖: ${finalState.messages[finalState.messages.length - 1].content}`);
    }

    rl.close();
}

main();