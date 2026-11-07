import dotenv from "dotenv";
dotenv.config({ path: ".env" });

import { getProviders, getHealth, testProvider, chat } from "./src/controllers/ai.controller.js";

console.log("=================================================================");
console.log("REAL COPILOT & GEMINI CONTROLLER TEST SUITE");
console.log("=================================================================");

function mockRes() {
  const res = {
    statusCode: 200,
    data: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.data = payload;
      return this;
    },
  };
  return res;
}

// Test 1: getProviders returns Gemini as defaultProvider
console.log("\n[Test 1] Controller getProviders API");
const provRes = mockRes();
await getProviders({}, provRes, (err) => { throw err; });
console.log("getProviders status:", provRes.statusCode);
console.log("defaultProvider:", provRes.data?.defaultProvider);
console.log("defaultModel:", provRes.data?.defaultModel);
const geminiInList = provRes.data?.providers.find((p) => p.id === "gemini");
console.log("Gemini configured:", geminiInList?.isConfigured);
if (provRes.data?.defaultProvider !== "gemini") {
  throw new Error(`Expected defaultProvider to be 'gemini', got '${provRes.data?.defaultProvider}'`);
}
console.log("✓ getProviders correctly sets Gemini as defaultProvider");

// Test 2: getHealth returns healthy with Gemini default
console.log("\n[Test 2] Controller getHealth API");
const healthRes = mockRes();
await getHealth({}, healthRes, (err) => { throw err; });
console.log("Health status:", healthRes.data?.status);
console.log("Health defaultProvider:", healthRes.data?.defaultProvider);
console.log("Health geminiConfigured:", healthRes.data?.geminiConfigured);
if (!healthRes.data?.geminiConfigured || healthRes.data?.defaultProvider !== "gemini") {
  throw new Error("getHealth did not confirm Gemini default/configured");
}
console.log("✓ getHealth successfully reports Gemini online & active");

// Test 3: Real testProvider API call
console.log("\n[Test 3] Controller testProvider live ping");
const pingRes = mockRes();
await testProvider({ body: { provider: "gemini", model: "gemini-3-flash-preview" } }, pingRes, (err) => { throw err; });
console.log("Ping statusCode:", pingRes.statusCode);
console.log("Ping provider:", pingRes.data?.provider);
console.log("Ping model:", pingRes.data?.model);
console.log("Ping latency:", pingRes.data?.latencyMs, "ms");
console.log("Ping response snippet:", pingRes.data?.response?.substring(0, 100));
if (pingRes.statusCode !== 200 || !pingRes.data?.success) {
  throw new Error(`testProvider failed: ${JSON.stringify(pingRes.data)}`);
}
console.log("✓ testProvider live ping succeeded!");

// Test 4: Real Copilot Chat Request through controller with DSA / Java prompt
console.log("\n[Test 4] Real Copilot Chat (DSA + Step-by-step + Complete Java + Big-O)");
const chatReq = {
  user: { userId: "user_test_real_gemini_123" },
  body: {
    provider: "default",
    model: "default",
    messages: [
      {
        role: "user",
        content: "Explain binary search step-by-step. Provide a complete, runnable Java solution and analyze its time and space complexity.",
      },
    ],
  },
};
const chatRes = mockRes();
await chat(chatReq, chatRes, (err) => { throw err; });
console.log("Chat statusCode:", chatRes.statusCode);
console.log("Chat provider used:", chatRes.data?.provider);
console.log("Chat model used:", chatRes.data?.model);
const reply = chatRes.data?.message?.content || "";
console.log("\n--- Preview of AI Reply (first 300 chars) ---");
console.log(reply.substring(0, 300));
console.log("--------------------------------------------");

// Verifications
const hasJava = reply.toLowerCase().includes("public class") && reply.toLowerCase().includes("binarysearch");
const hasTimeComplexity = /o\(\\log\s*[nN]\)/i.test(reply) || reply.toLowerCase().includes("o(log n)") || reply.toLowerCase().includes("logarithmic");
const hasSpaceComplexity = /o\(1\)/i.test(reply) || reply.toLowerCase().includes("constant space");
const hasStepByStep = reply.toLowerCase().includes("step") || reply.toLowerCase().includes("pointer") || reply.toLowerCase().includes("mid");

console.log("Verifications:");
console.log("- Used Gemini provider:", chatRes.data?.provider === "gemini" ? "✓ PASS" : "✗ FAIL");
console.log("- Contains complete Java code:", hasJava ? "✓ PASS" : "✗ FAIL");
console.log("- Contains step-by-step explanation:", hasStepByStep ? "✓ PASS" : "✗ FAIL");
console.log("- Contains Time Complexity:", hasTimeComplexity ? "✓ PASS" : "✗ FAIL");
console.log("- Contains Space Complexity:", hasSpaceComplexity ? "✓ PASS" : "✗ FAIL");

if (chatRes.data?.provider !== "gemini") {
  throw new Error("Chat completion did not use Gemini!");
}
if (!hasJava || !hasTimeComplexity || !hasSpaceComplexity) {
  throw new Error("Response did not satisfy quality criteria for Java / Big-O!");
}

console.log("\n=================================================================");
console.log("ALL REAL GEMINI & CONTROLLER INTEGRATION TESTS PASSED! ✓");
console.log("=================================================================");
