import { patternsChaptersPart1 } from "./patternsPart1.js";
import { patternsChaptersPart2 } from "./patternsPart2.js";

export const patternsResource = {
  id: 6,
  slug: "top-50-interview-patterns",
  category: "DSA",
  type: "PRACTICE",
  title: "Top 50 Interview Patterns",
  description:
    "Practice the most reusable coding patterns that frequently appear in technical interviews.",
  topics: "Sliding Window · DP · BFS · DFS",
  level: "ADVANCED",
  time: "45 min",
  estimatedHours: "28 hrs full mastery",
  icon: "↗",
  tags: [
    "Coding Patterns",
    "Sliding Window",
    "Two Pointers",
    "Binary Search",
    "BFS/DFS",
    "Dynamic Programming",
    "Backtracking",
    "Monotonic Stack",
    "Topological Sort",
    "Union Find",
    "Dijkstra",
    "Segment Tree"
  ],
  keywords: [
    "two pointers", "sliding window", "prefix sum", "kadane", "dutch national flag", "cyclic sort",
    "merge intervals", "in-place reversal", "fast slow pointers", "lru cache", "monotonic stack",
    "next greater element", "largest rectangle histogram", "monotonic deque", "binary search",
    "search rotated array", "koko eating bananas", "median two sorted arrays", "dfs", "bfs",
    "diameter binary tree", "lca", "serialize binary tree", "morris traversal", "bst validation",
    "top k elements", "k-way merge", "two heaps", "task scheduler", "backtracking", "subsets",
    "permutations", "combination sum", "n-queens", "word search", "palindrome partitioning",
    "connected components", "cycle detection", "topological sort", "dijkstra", "bellman-ford",
    "union-find", "minimum spanning tree", "bipartite", "1d dp", "0/1 knapsack", "unbounded knapsack",
    "lcs", "lis", "matrix dp", "interval dp", "state machine dp", "trie", "bit manipulation",
    "segment tree", "fenwick tree"
  ],
  description:
    "Master the 50 most frequently tested coding patterns for product-based company interviews with recognition signals, step-by-step blueprints, Java templates, complexity proofs, and 150+ verified LeetCode problems.",
  overview:
    "Instead of memorizing 1,000 isolated coding questions, top candidates master the 50 underlying algorithmic patterns that govern 95% of technical interviews. Every pattern in this practice sheet includes when to recognize it, core intuition, step-by-step approach, pseudocode, production-grade Java implementation, time & space complexity analysis, common pitfalls, variations, and verified LeetCode problems.",
  chapters: [...patternsChaptersPart1, ...patternsChaptersPart2],
  questionBank: [
    {
      id: "pat-qb-1",
      difficulty: "Beginner",
      topic: "Two Pointers vs Sliding Window",
      question: "How do you decide whether to use Two Pointers, Fixed Sliding Window, or Variable Sliding Window on a subarray problem?",
      sampleAnswer:
        "Use Opposite-Ends Two Pointers when the array is sorted and you are searching for pairs/triplets satisfying a sum or symmetry relation. Use a Fixed Sliding Window when the problem explicitly fixes the subarray length k. Use a Variable Sliding Window when looking for the longest/shortest contiguous subarray satisfying a monotonic condition (such as sum <= K with positive numbers or at most K distinct characters).",
      followUpQuestions: [
        "Why does the standard variable sliding window fail when the array contains negative numbers and you want the longest subarray with sum K?",
        "How do you replace a variable sliding window when negative numbers are present?"
      ],
      keyConcepts: ["Two Pointers", "Fixed Window", "Variable Window", "Monotonicity", "Prefix Sum + HashMap"]
    },
    {
      id: "pat-qb-2",
      difficulty: "Beginner",
      topic: "Fast & Slow Pointers",
      question: "Explain why Floyd's Tortoise and Hare algorithm is guaranteed to find the exact entry node of a linked list cycle.",
      sampleAnswer:
        "Suppose the distance from head to cycle start is L, the distance from cycle start to the meeting point is X, and the cycle length is C. When slow and fast meet, slow has traveled L + X steps and fast has traveled 2(L + X) steps. The difference L + X must be a multiple of C (k*C), so L = k*C - X. Therefore, starting one pointer at head and keeping the other at the meeting point—advancing both 1 step at a time—causes them to meet after L steps right at the cycle entry.",
      followUpQuestions: [
        "How is Floyd's cycle detection applied to 'Find the Duplicate Number' in an array of n+1 integers in [1..n]?",
        "What is the time and extra space complexity?"
      ],
      keyConcepts: ["Floyd's Cycle Detection", "Phase 1 & Phase 2", "Modular Arithmetic", "O(1) Space"]
    },
    {
      id: "pat-qb-3",
      difficulty: "Intermediate",
      topic: "Binary Search on Answer Space",
      question: "What is the exact invariant required to apply Binary Search on the Answer Space (Parametric Search), and how do you avoid off-by-one infinite loops?",
      sampleAnswer:
        "Binary Search on Answer requires a monotonic predicate feasible(mid) such that if mid is feasible, all values on one side of mid are also feasible (e.g., [False, False, True, True, True]). When searching for the minimum feasible mid in [lo, hi], test mid = lo + (hi - lo) / 2: if feasible(mid) is true, set hi = mid; otherwise set lo = mid + 1. Because mid floors toward lo when hi = lo + 1, lo + 1 always shrinks the range and terminates cleanly at lo == hi.",
      followUpQuestions: [
        "What happens if you search for the maximum feasible mid and set lo = mid without adjusting mid = lo + (hi - lo + 1) / 2?",
        "Walk through the feasible(capacity) helper for 'Capacity To Ship Packages Within D Days'."
      ],
      keyConcepts: ["Monotonic Predicate", "Search Space Bounds", "Midpoint Rounding", "O(N log(Range))"]
    },
    {
      id: "pat-qb-4",
      difficulty: "Intermediate",
      topic: "Monotonic Stack & Deque",
      question: "Compare Monotonic Stack (Patterns 10–12) and Monotonic Deque (Pattern 13). Why does Sliding Window Maximum require a Deque instead of a Stack?",
      sampleAnswer:
        "A Monotonic Stack only removes elements from the top when a new element violates monotonicity, which suffices for Next Greater Element and Largest Rectangle in Histogram. Sliding Window Maximum also requires expiring elements from the front of the structure when their index falls outside the left boundary [i - k + 1, i]. An ArrayDeque supports O(1) removal from both back (monotonicity enforcement) and front (window expiration), achieving O(n) total time.",
      followUpQuestions: [
        "Why do we store indices rather than raw values in the Monotonic Deque?",
        "How do you adapt Monotonic Deque to find the longest subarray with absolute difference <= limit?"
      ],
      keyConcepts: ["Monotonic Stack", "Monotonic Deque", "Amortized O(1)", "Index Expiration"]
    },
    {
      id: "pat-qb-5",
      difficulty: "Advanced",
      topic: "Dynamic Programming vs Graph Shortest Path",
      question: "How are Dynamic Programming on DAGs, Topological Sort (Pattern 34), Dijkstra's Algorithm (Pattern 35), and Bellman-Ford (Pattern 36) mathematically related?",
      sampleAnswer:
        "Dynamic Programming is shortest/longest path relaxation over a Directed Acyclic Graph (DAG) processed in topological order so every state is solved before its dependents. When the graph has cycles but non-negative edge weights, greedy ordering via a min-heap (Dijkstra) replaces static topological order. When negative weights or hop constraints exist, Bellman-Ford relaxes edges layer by layer (equivalent to DP over path length k from 1 to V-1).",
      followUpQuestions: [
        "Why does Dijkstra fail when an edge has a negative weight?",
        "Why must Bellman-Ford clone the dist[] array on each iteration when solving 'Cheapest Flights Within K Stops'?"
      ],
      keyConcepts: ["DAG Relaxation", "Topological Order", "Dijkstra Greedy Property", "Bellman-Ford Hop DP"]
    },
    {
      id: "pat-qb-6",
      difficulty: "Advanced",
      topic: "0/1 vs Unbounded Knapsack & Space Optimization",
      question: "Why does the 1D space-optimized loop iterate backwards for 0/1 Knapsack (Pattern 40) and forwards for Unbounded Knapsack (Pattern 41)?",
      sampleAnswer:
        "In 0/1 Knapsack, each item can be used at most once, so dp[i][w] depends on the previous row dp[i-1][w - weight]. Iterating w backwards from W down to weight ensures dp[w - weight] still holds the previous row's value before being overwritten. In Unbounded Knapsack, each item can be reused unlimited times, so dp[i][w] depends on the current row dp[i][w - weight]; iterating w forwards intentionally uses the already-updated current row value.",
      followUpQuestions: [
        "In Coin Change II (number of combinations), why does putting the coins loop outside and amount loop inside count combinations, whereas reversing the loops counts permutations?",
        "How do you reconstruct the chosen items when using a 1D DP array?"
      ],
      keyConcepts: ["0/1 Knapsack", "Unbounded Knapsack", "Reverse vs Forward Iteration", "Combinations vs Permutations"]
    }
  ]
};
