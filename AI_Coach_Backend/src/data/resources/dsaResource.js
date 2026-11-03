/**
 * RESOURCE 1 — DATA STRUCTURES & ALGORITHMS
 * Complete 12-Chapter Java-focused DSA Interview Preparation Library
 */

export const dsaResource = {
  id: 1,
  slug: "data-structures-and-algorithms",
  category: "DSA",
  type: "CHEAT SHEET",
  title: "Data Structures & Algorithms",
  description:
    "Core patterns, complexity concepts and problem-solving techniques for technical interviews.",
  topics: "Arrays · Strings · Trees · Graphs",
  level: "INTERMEDIATE",
  time: "25 min",
  estimatedHours: "18 hrs full mastery",
  icon: "</>",
  tags: [
    "DSA",
    "Big O",
    "Arrays",
    "Strings",
    "Hashing",
    "Linked Lists",
    "Stacks",
    "Queues",
    "Trees",
    "BST",
    "Graphs",
    "BFS",
    "DFS",
    "Dijkstra",
    "Heaps",
    "Greedy",
    "Backtracking",
    "Dynamic Programming",
    "Bit Manipulation",
    "Trie",
    "Segment Tree",
    "Fenwick Tree",
    "Java",
  ],
  externalReferences: [
    {
      title: "Oracle Java 21 Collections Framework Documentation",
      url: "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/doc-files/coll-overview.html",
      source: "Official Java Documentation",
    },
    {
      title: "LeetCode Explore — Learn Data Structures & Algorithms",
      url: "https://leetcode.com/explore/",
      source: "LeetCode",
    },
    {
      title: "GeeksforGeeks Data Structures Reference",
      url: "https://www.geeksforgeeks.org/data-structures/",
      source: "GeeksforGeeks",
    },
  ],
  chapters: [
    {
      chapterId: "dsa-ch-1",
      number: 1,
      title: "Chapter 1 — Complexity Analysis",
      estimatedMinutes: 35,
      summary:
        "Master asymptotic notation, time and space complexity, best/average/worst cases, and amortized analysis for dynamic structures.",
      revisionSummary: [
        "Big O upper-bounds growth rate as input size n approaches infinity; drop constants and lower-order terms.",
        "Space complexity includes both auxiliary heap/array allocations and the maximum depth of the recursion call stack.",
        "Amortized analysis proves that occasional expensive operations (like ArrayList resizing) average out to O(1) over a sequence of operations.",
      ],
      topics: [
        {
          topicId: "dsa-ch1-t1",
          title: "Big O, Time & Space Complexity, and Case Analysis",
          definition:
            "Asymptotic complexity measures how an algorithm's runtime (time complexity) and memory footprint (space complexity) scale with input size n.",
          intuition:
            "Hardware speed varies, but the number of elementary operations as n grows from 100 to 1,000,000 determines whether an algorithm finishes in 1 millisecond or 10 hours. In interviews, n <= 10^5 typically requires O(n log n) or O(n).",
          explanation:
            "Big O (O) describes an asymptotic upper bound, Omega (Ω) describes a lower bound, and Theta (Θ) describes a tight bound. We evaluate Best Case (e.g., target at index 0 in linear search: O(1)), Average Case (expected over random inputs, e.g., QuickSort with random pivot: O(n log n)), and Worst Case (adversarial input, e.g., unbalanced QuickSort: O(n^2)). Auxiliary space measures extra memory beyond the input, including recursion frames.",
          codeLanguage: "java",
          codeExample: `import java.util.Arrays;

public class ComplexityExamples {
    // O(1) Time, O(1) Auxiliary Space
    public static int getFirstElement(int[] nums) {
        if (nums == null || nums.length == 0) return -1;
        return nums[0];
    }

    // O(log n) Time, O(1) Space — Iterative Binary Search
    public static int binarySearch(int[] sorted, int target) {
        int lo = 0, hi = sorted.length - 1;
        while (lo <= hi) {
            int mid = lo + (hi - lo) / 2;
            if (sorted[mid] == target) return mid;
            if (sorted[mid] < target) lo = mid + 1;
            else hi = mid - 1;
        }
        return -1;
    }

    // O(n) Time across all iterations (Amortized O(1) inner pointer advancement)
    public static int longestOnesSubarray(int[] nums) {
        int left = 0, zeros = 0, best = 0;
        for (int right = 0; right < nums.length; right++) {
            if (nums[right] == 0) zeros++;
            while (zeros > 1) {
                if (nums[left++] == 0) zeros--;
            }
            best = Math.max(best, right - left + 1);
        }
        return best;
    }

    public static void main(String[] args) {
        int[] arr = {1, 3, 5, 7, 9, 11};
        System.out.println("Index of 7: " + binarySearch(arr, 7));
    }
}`,
          timeComplexity: "O(1), O(log n), O(n), O(n log n), O(n^2), O(2^n)",
          spaceComplexity: "O(1) iterative vs O(recursion depth) recursive",
          commonMistakes: [
            "Assuming nested loops are always O(n^2) even when the inner pointer only moves forward n times total (which is O(n) amortized).",
            "Forgetting that String concatenation inside a Java loop (`s += ch`) copies the character array each time, turning an O(n) loop into O(n^2).",
            "Ignoring recursion stack space when claiming an algorithm on a skewed tree is O(1) space.",
          ],
          interviewQuestions: [
            {
              question:
                "Why is appending to a Java ArrayList O(1) amortized even though resizing copies all n elements?",
              answer:
                "When capacity doubles (1, 2, 4, 8, ..., n), the total copy work over n insertions is 1 + 2 + 4 + ... + n/2 < n. Dividing total work (n pushes + <n copies = 2n) by n operations yields O(1) amortized time per insertion.",
            },
            {
              question:
                "What is the time complexity of building a binary heap from an unsorted array of n elements?",
              answer:
                "Bottom-up heapify (`Floyd's algorithm`) takes O(n) time, not O(n log n), because half the nodes are leaves (0 swaps), a quarter are at height 1 (<=1 swap), and the sum of k / 2^k converges to O(n).",
            },
          ],
          practiceProblems: [
            {
              title: "Running Sum of 1d Array",
              difficulty: "Easy",
              url: "https://leetcode.com/problems/running-sum-of-1d-array/",
              platform: "LeetCode",
            },
            {
              title: "Pow(x, n) — Fast Exponentiation O(log n)",
              difficulty: "Medium",
              url: "https://leetcode.com/problems/powx-n/",
              platform: "LeetCode",
            },
          ],
        },
      ],
      quiz: {
        quizId: "dsa-ch1-quiz",
        title: "Complexity Analysis Mastery Quiz",
        questions: [
          {
            id: "q1",
            type: "complexity",
            prompt:
              "What is the time complexity of two nested loops where the outer loop runs for i = 1 to n, and the inner loop runs for j = 1 to n with step j += i?",
            options: ["O(n)", "O(n log n)", "O(n sqrt(n))", "O(n^2)"],
            correctIndex: 1,
            topic: "Harmonic Series & Big O",
            explanation:
              "For each i, the inner loop runs n/i times. Summing n/1 + n/2 + n/3 + ... + n/n = n(1 + 1/2 + ... + 1/n) = O(n log n) by the harmonic series.",
          },
          {
            id: "q2",
            type: "conceptual",
            prompt:
              "What is the worst-case auxiliary space complexity of recursive Depth-First Search on a binary tree with n nodes?",
            options: ["O(1)", "O(log n)", "O(n)", "O(n log n)"],
            correctIndex: 2,
            topic: "Space Complexity",
            explanation:
              "A skewed binary tree (like a linked list) has height n, so the call stack holds up to O(n) activation frames in the worst case.",
          },
        ],
      },
    },
    {
      chapterId: "dsa-ch-2",
      number: 2,
      title: "Chapter 2 — Arrays and Strings",
      estimatedMinutes: 55,
      summary:
        "Master contiguous memory operations, prefix sums, two pointers, sliding window, Kadane's algorithm, binary search, sorting, and string manipulation.",
      revisionSummary: [
        "Prefix sums turn repeated range sum queries [L, R] into O(1) lookups after O(n) preprocessing.",
        "Use Two Pointers on sorted arrays or palindromes, and Sliding Window for contiguous subarrays satisfying a monotonic constraint.",
        "Kadane's algorithm tracks the maximum subarray ending at index i by deciding whether to extend the previous subarray or start fresh at nums[i].",
      ],
      topics: [
        {
          topicId: "dsa-ch2-t1",
          title: "Prefix Sums, Two Pointers, Sliding Window & Kadane's Algorithm",
          definition:
            "Contiguous array techniques avoid redundant O(n^2) scans by maintaining running aggregates or monotonic window boundaries.",
          intuition:
            "When a subarray expands or shrinks by one element, 99% of the elements inside it remain unchanged. Updating boundary state in O(1) reduces quadratic brute force to linear O(n) time.",
          explanation:
            "1. Prefix Sum: `pref[i + 1] = pref[i] + nums[i]`, so `sum(L..R) = pref[R + 1] - pref[L]`.\n2. Two Pointers: Converging pointers (`left = 0, right = n - 1`) for sorted pair targets, or read/write pointers for in-place deduplication.\n3. Sliding Window: Expand `right` each step; while window invariant is violated, advance `left`.\n4. Kadane's Algorithm: `curr = Math.max(nums[i], curr + nums[i]); best = Math.max(best, curr)`.\n5. Binary Search & Sorting: Use `Arrays.sort` (Dual-Pivot Quicksort for primitives, TimSort for objects) and binary search on index or answer space.",
          codeLanguage: "java",
          codeExample: `import java.util.*;

public class ArrayAndStringPatterns {
    // 1. Kadane's Algorithm — Maximum Subarray Sum O(n)
    public static int maxSubArray(int[] nums) {
        int currentMax = nums[0];
        int globalMax = nums[0];
        for (int i = 1; i < nums.length; i++) {
            currentMax = Math.max(nums[i], currentMax + nums[i]);
            globalMax = Math.max(globalMax, currentMax);
        }
        return globalMax;
    }

    // 2. Sliding Window — Longest Substring Without Repeating Characters O(n)
    public static int lengthOfLongestSubstring(String s) {
        int[] lastSeen = new int[128];
        Arrays.fill(lastSeen, -1);
        int left = 0, maxLen = 0;
        for (int right = 0; right < s.length(); right++) {
            char c = s.charAt(right);
            if (lastSeen[c] >= left) {
                left = lastSeen[c] + 1;
            }
            lastSeen[c] = right;
            maxLen = Math.max(maxLen, right - left + 1);
        }
        return maxLen;
    }

    // 3. Prefix Sum — Range Sum Query
    public static int[] buildPrefixSum(int[] nums) {
        int[] prefix = new int[nums.length + 1];
        for (int i = 0; i < nums.length; i++) {
            prefix[i + 1] = prefix[i] + nums[i];
        }
        return prefix;
    }

    public static void main(String[] args) {
        int[] nums = {-2, 1, -3, 4, -1, 2, 1, -5, 4};
        System.out.println("Kadane Max Subarray: " + maxSubArray(nums)); // 6
        System.out.println("Longest Unique Substring: " + lengthOfLongestSubstring("abcabcbb")); // 3
    }
}`,
          timeComplexity: "O(n) for Prefix Sum, Two Pointers, Sliding Window, Kadane",
          spaceComplexity: "O(1) auxiliary for Two Pointers/Kadane; O(n) for Prefix array",
          commonMistakes: [
            "Using Sliding Window for longest subarray with sum K when the array contains negative numbers (monotonicity breaks; use Prefix Sum + HashMap instead).",
            "Initializing `globalMax = 0` in Kadane's algorithm, which returns 0 instead of the largest negative number on an all-negative array.",
            "Using `(lo + hi) / 2` in Binary Search instead of `lo + (hi - lo) / 2`, risking 32-bit signed integer overflow.",
          ],
          interviewQuestions: [
            {
              question:
                "Why does the variable-size sliding window fail to find the longest subarray with sum <= K when negative numbers exist?",
              answer:
                "Sliding window relies on the property that expanding `right` increases the sum and advancing `left` decreases it. With negative numbers, expanding `right` can decrease the sum, so shrinking `left` prematurely misses valid subarrays.",
            },
          ],
          practiceProblems: [
            {
              title: "Maximum Subarray (Kadane's Algorithm)",
              difficulty: "Medium",
              url: "https://leetcode.com/problems/maximum-subarray/",
              platform: "LeetCode",
            },
            {
              title: "Longest Substring Without Repeating Characters",
              difficulty: "Medium",
              url: "https://leetcode.com/problems/longest-substring-without-repeating-characters/",
              platform: "LeetCode",
            },
            {
              title: "Container With Most Water",
              difficulty: "Medium",
              url: "https://leetcode.com/problems/container-with-most-water/",
              platform: "LeetCode",
            },
          ],
        },
      ],
      quiz: {
        quizId: "dsa-ch2-quiz",
        title: "Arrays & Strings Pattern Quiz",
        questions: [
          {
            id: "q1",
            type: "java",
            prompt:
              "For `nums = [-5, -2, -9]`, what should Kadane's algorithm return as the non-empty maximum subarray sum?",
            options: ["0", "-2", "-5", "-16"],
            correctIndex: 1,
            topic: "Kadane's Algorithm",
            explanation:
              "When initialized with `nums[0]`, Kadane's algorithm evaluates `-2` as the maximum single-element subarray.",
          },
          {
            id: "q2",
            type: "conceptual",
            prompt:
              "Which Java class should you use when building a string inside a loop on a single thread?",
            options: ["String", "StringBuilder", "StringBuffer", "CharSequence"],
            correctIndex: 1,
            topic: "String Manipulation",
            explanation:
              "StringBuilder is mutable and non-synchronized, offering O(1) amortized append without thread-synchronization overhead.",
          },
        ],
      },
    },
    {
      chapterId: "dsa-ch-3",
      number: 3,
      title: "Chapter 3 — Hashing",
      estimatedMinutes: 40,
      titleShort: "Hashing",
      summary:
        "Understand HashMap and HashSet internals, hash functions, collision resolution, frequency maps, and prefix-sum subarray patterns.",
      revisionSummary: [
        "Java HashMap uses an array of buckets with separate chaining that converts chains of length >= 8 into Red-Black Trees when capacity >= 64.",
        "Prefix Sum + HashMap solves 'Subarray Sum Equals K' in O(n) time even with negative numbers by counting how many times `currentSum - k` has appeared.",
      ],
      topics: [
        {
          topicId: "dsa-ch3-t1",
          title: "HashMap, HashSet, Collision Handling & Subarray Sum Patterns",
          definition:
            "A hash table maps keys to values in O(1) average time using a hash function `index = (hash(key) & 0x7fffffff) % capacity`.",
          intuition:
            "Whenever an interview problem asks 'Have we seen complement X before?' or 'How many times has prefix sum S - K occurred?', hashing replaces an O(n) backward scan with an O(1) lookup.",
          explanation:
            "In Java 8+, `HashMap` stores `Node<K,V>[] table`. It mixes high bits into low bits via `(h = key.hashCode()) ^ (h >>> 16)` to reduce collisions when table length is a power of two. Collisions are handled via linked lists that treeify into Red-Black Trees at 8 nodes, bounding worst-case lookup to O(log n) for comparable keys. Always seed `{0: 1}` in prefix-sum frequency maps to account for subarrays starting at index 0.",
          codeLanguage: "java",
          codeExample: `import java.util.*;

public class HashingPatterns {
    // Subarray Sum Equals K — O(n) Time, O(n) Space
    public static int subarraySum(int[] nums, int k) {
        Map<Integer, Integer> prefixCounts = new HashMap<>();
        prefixCounts.put(0, 1); // Base case: empty prefix has sum 0
        int runningSum = 0;
        int count = 0;

        for (int num : nums) {
            runningSum += num;
            count += prefixCounts.getOrDefault(runningSum - k, 0);
            prefixCounts.put(runningSum, prefixCounts.getOrDefault(runningSum, 0) + 1);
        }
        return count;
    }

    public static void main(String[] args) {
        int[] nums = {1, 2, 3, -2, 2};
        System.out.println("Subarrays summing to 3: " + subarraySum(nums, 3)); // 3
    }
}`,
          timeComplexity: "O(1) average lookup/insert; O(n) for full array scan",
          spaceComplexity: "O(n) to store distinct keys or prefix sums",
          commonMistakes: [
            "Using mutable objects (like `int[]` or `ArrayList` that you later mutate) as `HashMap` keys, corrupting bucket lookup.",
            "Forgetting `prefixCounts.put(0, 1)` in Subarray Sum Equals K, missing subarrays that start at index 0.",
          ],
          interviewQuestions: [
            {
              question:
                "What happens if two unequal objects in Java return the same `hashCode()`?",
              answer:
                "A hash collision occurs: both keys map to the same bucket index. `HashMap` traverses the bucket's linked list or Red-Black Tree and uses `.equals()` to distinguish the keys.",
            },
          ],
          practiceProblems: [
            {
              title: "Subarray Sum Equals K",
              difficulty: "Medium",
              url: "https://leetcode.com/problems/subarray-sum-equals-k/",
              platform: "LeetCode",
            },
            {
              title: "Group Anagrams",
              difficulty: "Medium",
              url: "https://leetcode.com/problems/group-anagrams/",
              platform: "LeetCode",
            },
          ],
        },
      ],
      quiz: {
        quizId: "dsa-ch3-quiz",
        title: "Hashing & Prefix Frequency Quiz",
        questions: [
          {
            id: "q1",
            type: "java",
            prompt:
              "In Java 8+ `HashMap`, what happens when a single bucket's collision chain reaches 8 nodes and total table capacity is at least 64?",
            options: [
              "It throws a CollisionOverflowException",
              "It converts the linked list in that bucket into a Red-Black Tree",
              "It switches to open addressing with linear probing",
              "It drops the oldest entry in the bucket",
            ],
            correctIndex: 1,
            topic: "HashMap Internals",
            explanation:
              "Java 8+ treeifies chains of length >= 8 (when capacity >= 64) into Red-Black Trees, improving worst-case lookup from O(n) to O(log n).",
          },
        ],
      },
    },
    {
      chapterId: "dsa-ch-4",
      number: 4,
      title: "Chapter 4 — Linked Lists",
      estimatedMinutes: 40,
      summary:
        "Master singly and doubly linked lists, in-place pointer reversal, Floyd's cycle detection, fast/slow pointers, and list merging.",
      revisionSummary: [
        "Always use a `dummy` sentinel node when the head of a linked list might change (deletion, merge, partition).",
        "Save `ListNode nextTemp = curr.next` BEFORE overwriting `curr.next` to avoid losing the rest of the list.",
      ],
      topics: [
        {
          topicId: "dsa-ch4-t1",
          title: "Reversal, Fast & Slow Pointers, Cycle Detection & Merge",
          definition:
            "Linked lists store nodes connected by references (`next` and optionally `prev`), enabling O(1) pointer splicing without contiguous array reallocation.",
          intuition:
            "Pointer manipulation problems become trivial when you draw the 3 pointers (`prev`, `curr`, `next`) before and after a single step, and use Floyd's Tortoise and Hare (`slow` moves 1 step, `fast` moves 2 steps) to locate midpoints or cycles in O(1) space.",
          explanation:
            "In Floyd's Cycle Detection, if a cycle of length C exists, `fast` gains 1 node per step on `slow` once both enter the cycle, guaranteeing they meet. Resetting one pointer to `head` and advancing both by 1 step meets at the exact cycle entry node.",
          codeLanguage: "java",
          codeExample: `public class LinkedListPatterns {
    public static class ListNode {
        int val;
        ListNode next;
        ListNode(int val) { this.val = val; }
    }

    // 1. In-Place Iterative Reversal — O(n) Time, O(1) Space
    public static ListNode reverseList(ListNode head) {
        ListNode prev = null, curr = head;
        while (curr != null) {
            ListNode nextTemp = curr.next;
            curr.next = prev;
            prev = curr;
            curr = nextTemp;
        }
        return prev;
    }

    // 2. Floyd's Cycle Entry Detection — O(n) Time, O(1) Space
    public static ListNode detectCycleEntry(ListNode head) {
        ListNode slow = head, fast = head;
        while (fast != null && fast.next != null) {
            slow = slow.next;
            fast = fast.next.next;
            if (slow == fast) {
                ListNode entry = head;
                while (entry != slow) {
                    entry = entry.next;
                    slow = slow.next;
                }
                return entry;
            }
        }
        return null;
    }

    // 3. Merge Two Sorted Lists
    public static ListNode mergeTwoLists(ListNode l1, ListNode l2) {
        ListNode dummy = new ListNode(0), tail = dummy;
        while (l1 != null && l2 != null) {
            if (l1.val <= l2.val) { tail.next = l1; l1 = l1.next; }
            else { tail.next = l2; l2 = l2.next; }
            tail = tail.next;
        }
        tail.next = (l1 != null) ? l1 : l2;
        return dummy.next;
    }
}`,
          timeComplexity: "O(n) time for reversal, cycle detection, and merge",
          spaceComplexity: "O(1) auxiliary space",
          commonMistakes: [
            "Checking `fast.next.next` without first verifying `fast != null && fast.next != null`, causing `NullPointerException`.",
            "Forgetting to sever the first half's tail (`slow.next = null`) when splitting a list for Merge Sort or Reorder List.",
          ],
          interviewQuestions: [
            {
              question:
                "Why do `entry` (from head) and `slow` (from meeting point) meet at the start of the cycle in Floyd's algorithm?",
              answer:
                "If distance from head to cycle start is L, distance from cycle start to meeting point is X, and cycle length is C, then `2(L + X) = L + X + kC`, so `L = kC - X`. Advancing L steps from the meeting point wraps around to the cycle start.",
            },
          ],
          practiceProblems: [
            {
              title: "Reverse Linked List",
              difficulty: "Easy",
              url: "https://leetcode.com/problems/reverse-linked-list/",
              platform: "LeetCode",
            },
            {
              title: "Linked List Cycle II",
              difficulty: "Medium",
              url: "https://leetcode.com/problems/linked-list-cycle-ii/",
              platform: "LeetCode",
            },
            {
              title: "Merge Two Sorted Lists",
              difficulty: "Easy",
              url: "https://leetcode.com/problems/merge-two-sorted-lists/",
              platform: "LeetCode",
            },
          ],
        },
      ],
    },
    {
      chapterId: "dsa-ch-5",
      number: 5,
      title: "Chapter 5 — Stacks and Queues",
      estimatedMinutes: 45,
      summary:
        "Master LIFO stacks, FIFO queues, ArrayDeque, monotonic stacks for Next Greater Element, and monotonic deques for Sliding Window Maximum.",
      revisionSummary: [
        "In Java, prefer `Deque<Integer> stack = new ArrayDeque<>()` over legacy `java.util.Stack` (which is synchronized on Vector).",
        "A monotonic stack maintains indices in increasing or decreasing order so every element is pushed once and popped at most once: O(n) total time.",
      ],
      topics: [
        {
          topicId: "dsa-ch5-t1",
          title: "Monotonic Stack, Next Greater Element & Sliding Window Maximum",
          definition:
            "Monotonic stacks and deques preserve a sorted invariant among candidate indices, discarding dominated elements as soon as a stronger element arrives.",
          intuition:
            "If you are looking for the next warmer day, any previous colder day waiting on the stack is resolved the moment today's warmer temperature appears.",
          explanation:
            "For Next Greater Element, store indices in a decreasing monotonic stack: when `nums[i] > nums[stack.peek()]`, pop and record `nums[i]` as the answer. For Sliding Window Maximum of size k, maintain a decreasing `ArrayDeque`: evict out-of-window indices from the front (`dq.peekFirst() <= i - k`) and pop smaller elements from the back (`nums[dq.peekLast()] <= nums[i]`).",
          codeLanguage: "java",
          codeExample: `import java.util.*;

public class StackAndQueuePatterns {
    // Next Greater Element (Daily Temperatures style) — O(n) Time, O(n) Space
    public static int[] nextGreaterDistance(int[] temps) {
        int n = temps.length;
        int[] ans = new int[n];
        Deque<Integer> stack = new ArrayDeque<>();
        for (int i = 0; i < n; i++) {
            while (!stack.isEmpty() && temps[i] > temps[stack.peek()]) {
                int prevIdx = stack.pop();
                ans[prevIdx] = i - prevIdx;
            }
            stack.push(i);
        }
        return ans;
    }

    // Sliding Window Maximum — O(n) Time, O(k) Space
    public static int[] maxSlidingWindow(int[] nums, int k) {
        int n = nums.length;
        int[] result = new int[n - k + 1];
        Deque<Integer> dq = new ArrayDeque<>();

        for (int i = 0; i < n; i++) {
            if (!dq.isEmpty() && dq.peekFirst() <= i - k) {
                dq.pollFirst();
            }
            while (!dq.isEmpty() && nums[dq.peekLast()] <= nums[i]) {
                dq.pollLast();
            }
            dq.offerLast(i);
            if (i >= k - 1) {
                result[i - k + 1] = nums[dq.peekFirst()];
            }
        }
        return result;
    }
}`,
          timeComplexity: "O(n) time — each index is pushed and popped at most once",
          spaceComplexity: "O(n) for Monotonic Stack; O(k) for Sliding Window Deque",
          commonMistakes: [
            "Pushing values instead of indices onto the monotonic stack when you need distances, widths, or window expiration checks.",
          ],
          interviewQuestions: [
            {
              question:
                "Why is `ArrayDeque` faster than `java.util.Stack` and `LinkedList` for stack operations in Java?",
              answer:
                "`java.util.Stack` extends `Vector` and synchronizes every method call. `LinkedList` allocates a heap node object on every push. `ArrayDeque` uses a cache-friendly circular array with zero synchronization overhead.",
            },
          ],
          practiceProblems: [
            {
              title: "Valid Parentheses",
              difficulty: "Easy",
              url: "https://leetcode.com/problems/valid-parentheses/",
              platform: "LeetCode",
            },
            {
              title: "Daily Temperatures",
              difficulty: "Medium",
              url: "https://leetcode.com/problems/daily-temperatures/",
              platform: "LeetCode",
            },
            {
              title: "Sliding Window Maximum",
              difficulty: "Hard",
              url: "https://leetcode.com/problems/sliding-window-maximum/",
              platform: "LeetCode",
            },
          ],
        },
      ],
    },
    {
      chapterId: "dsa-ch-6",
      number: 6,
      title: "Chapter 6 — Trees",
      estimatedMinutes: 55,
      summary:
        "Master Binary Trees, BSTs, DFS/BFS traversals, height & diameter, Lowest Common Ancestor, balanced trees, and tree construction from traversals.",
      revisionSummary: [
        "BST validation requires passing `(minVal, maxVal)` bounds down the recursion; checking only immediate children is a bug.",
        "Tree diameter at `node` is `leftHeight + rightHeight`, while the function returns `1 + Math.max(leftHeight, rightHeight)` to its parent.",
      ],
      topics: [
        {
          topicId: "dsa-ch6-t1",
          title: "Traversals, Height & Diameter, LCA, BST Validation & Construction",
          definition:
            "A binary tree is a hierarchical structure where each node has `left` and `right` children; a Binary Search Tree (BST) enforces `max(leftSubtree) < node.val < min(rightSubtree)`.",
          intuition:
            "Most tree problems reduce to asking: 'What information do I need from my left and right subtrees (postorder), or what constraint must I pass down from my parent (preorder)?'",
          explanation:
            "Preorder (`Root, Left, Right`) clones/serializes roots first; Inorder (`Left, Root, Right`) visits a BST in sorted order; Postorder (`Left, Right, Root`) aggregates heights, diameters, and LCA bottom-up; Level-order (BFS with `Queue`) processes nodes layer by layer.",
          codeLanguage: "java",
          codeExample: `import java.util.*;

public class TreePatterns {
    public static class TreeNode {
        int val;
        TreeNode left, right;
        TreeNode(int val) { this.val = val; }
    }

    private static int maxDiameter = 0;

    public static int diameterOfBinaryTree(TreeNode root) {
        maxDiameter = 0;
        height(root);
        return maxDiameter;
    }

    private static int height(TreeNode node) {
        if (node == null) return 0;
        int leftH = height(node.left);
        int rightH = height(node.right);
        maxDiameter = Math.max(maxDiameter, leftH + rightH);
        return 1 + Math.max(leftH, rightH);
    }

    // Lowest Common Ancestor in Binary Tree — O(n) Time, O(h) Space
    public static TreeNode lowestCommonAncestor(TreeNode root, TreeNode p, TreeNode q) {
        if (root == null || root == p || root == q) return root;
        TreeNode left = lowestCommonAncestor(root.left, p, q);
        TreeNode right = lowestCommonAncestor(root.right, p, q);
        if (left != null && right != null) return root;
        return left != null ? left : right;
    }

    // Validate BST with Long range bounds
    public static boolean isValidBST(TreeNode root) {
        return validate(root, Long.MIN_VALUE, Long.MAX_VALUE);
    }

    private static boolean validate(TreeNode node, long min, long max) {
        if (node == null) return true;
        if (node.val <= min || node.val >= max) return false;
        return validate(node.left, min, node.val) && validate(node.right, node.val, max);
    }
}`,
          timeComplexity: "O(n) time visiting each node once",
          spaceComplexity: "O(h) recursion stack where h is tree height (O(log n) balanced, O(n) skewed)",
          commonMistakes: [
            "Using `Integer.MIN_VALUE` / `Integer.MAX_VALUE` as BST sentinel bounds when a node's value itself equals `Integer.MAX_VALUE` (use `Long` or `Integer` object nulls).",
          ],
          interviewQuestions: [
            {
              question:
                "Why do you need both Preorder and Inorder traversals to uniquely reconstruct a general Binary Tree?",
              answer:
                "Preorder identifies the root of each subtree first, while Inorder splits the remaining elements into the exact left-subtree and right-subtree slices.",
            },
          ],
          practiceProblems: [
            {
              title: "Diameter of Binary Tree",
              difficulty: "Easy",
              url: "https://leetcode.com/problems/diameter-of-binary-tree/",
              platform: "LeetCode",
            },
            {
              title: "Lowest Common Ancestor of a Binary Tree",
              difficulty: "Medium",
              url: "https://leetcode.com/problems/lowest-common-ancestor-of-a-binary-tree/",
              platform: "LeetCode",
            },
            {
              title: "Construct Binary Tree from Preorder and Inorder Traversal",
              difficulty: "Medium",
              url: "https://leetcode.com/problems/construct-binary-tree-from-preorder-and-inorder-traversal/",
              platform: "LeetCode",
            },
          ],
        },
      ],
    },
    {
      chapterId: "dsa-ch-7",
      number: 7,
      title: "Chapter 7 — Graphs",
      estimatedMinutes: 65,
      summary:
        "Master adjacency representations, BFS, DFS, cycle detection, Kahn's topological sort, Dijkstra's shortest path, MST, and Disjoint Set Union (DSU).",
      revisionSummary: [
        "Use BFS for unweighted shortest paths, Dijkstra (Min-Heap) for non-negative weighted shortest paths, and Kahn's algorithm for DAG dependency ordering.",
        "Disjoint Set Union with path compression and union by rank achieves O(alpha(V)) ~ O(1) per operation.",
      ],
      topics: [
        {
          topicId: "dsa-ch7-t1",
          title: "BFS, DFS, Topological Sort, Dijkstra's Algorithm & Disjoint Set Union",
          definition:
            "A graph G = (V, E) models pairwise relationships; sparse graphs use Adjacency Lists (`List<List<int[]>>`) of size O(V + E).",
          intuition:
            "Mark nodes visited WHEN ENQUEUING in BFS (not when dequeuing) to prevent duplicate queue insertions. For directed cycle detection, track 3 states (0 = unvisited, 1 = visiting on current DFS path, 2 = completed) or check if Kahn's topological sort visits fewer than V nodes.",
          explanation:
            "Dijkstra pops the vertex u with minimum tentative distance `dist[u]` from a `PriorityQueue`, skips stale heap entries (`d > dist[u]`), and relaxes edges `dist[v] = dist[u] + w`. DSU maintains connected components and detects cycles in Kruskal's Minimum Spanning Tree.",
          codeLanguage: "java",
          codeExample: `import java.util.*;

public class GraphAlgorithms {
    // 1. Kahn's Topological Sort (BFS Indegree) — O(V + E)
    public static int[] topologicalSort(int numCourses, int[][] prerequisites) {
        List<List<Integer>> adj = new ArrayList<>();
        int[] indegree = new int[numCourses];
        for (int i = 0; i < numCourses; i++) adj.add(new ArrayList<>());
        for (int[] pre : prerequisites) {
            adj.get(pre[1]).add(pre[0]);
            indegree[pre[0]]++;
        }
        Queue<Integer> q = new ArrayDeque<>();
        for (int i = 0; i < numCourses; i++) {
            if (indegree[i] == 0) q.offer(i);
        }
        int[] order = new int[numCourses];
        int idx = 0;
        while (!q.isEmpty()) {
            int u = q.poll();
            order[idx++] = u;
            for (int v : adj.get(u)) {
                if (--indegree[v] == 0) q.offer(v);
            }
        }
        return idx == numCourses ? order : new int[0]; // Empty if cycle exists
    }

    // 2. Dijkstra's Shortest Path — O((V + E) log V)
    public static int[] dijkstra(int n, List<List<int[]>> adj, int src) {
        int[] dist = new int[n];
        Arrays.fill(dist, Integer.MAX_VALUE);
        dist[src] = 0;
        PriorityQueue<int[]> pq = new PriorityQueue<>(Comparator.comparingInt(a -> a[1]));
        pq.offer(new int[]{src, 0});

        while (!pq.isEmpty()) {
            int[] curr = pq.poll();
            int u = curr[0], d = curr[1];
            if (d > dist[u]) continue; // Skip outdated heap entry
            for (int[] edge : adj.get(u)) {
                int v = edge[0], weight = edge[1];
                if (dist[u] + weight < dist[v]) {
                    dist[v] = dist[u] + weight;
                    pq.offer(new int[]{v, dist[v]});
                }
            }
        }
        return dist;
    }

    // 3. Disjoint Set Union (Union-Find)
    public static class DSU {
        int[] parent, rank;
        public DSU(int n) {
            parent = new int[n];
            rank = new int[n];
            for (int i = 0; i < n; i++) parent[i] = i;
        }
        public int find(int x) {
            if (parent[x] != x) parent[x] = find(parent[x]);
            return parent[x];
        }
        public boolean union(int a, int b) {
            int ra = find(a), rb = find(b);
            if (ra == rb) return false;
            if (rank[ra] < rank[rb]) parent[ra] = rb;
            else if (rank[ra] > rank[rb]) parent[rb] = ra;
            else { parent[rb] = ra; rank[ra]++; }
            return true;
        }
    }
}`,
          timeComplexity: "BFS/DFS/Topo: O(V + E); Dijkstra: O((V + E) log V); DSU: O(alpha(V))",
          spaceComplexity: "O(V + E) for adjacency list and auxiliary queues",
          commonMistakes: [
            "Applying Dijkstra's algorithm on graphs with negative edge weights (greedy finality fails; use Bellman-Ford).",
            "Marking BFS nodes visited on poll() instead of offer(), causing exponential queue blowup on dense grids.",
          ],
          interviewQuestions: [
            {
              question:
                "How do you detect a cycle in a directed graph vs an undirected graph?",
              answer:
                "In an undirected graph, a DFS edge to an already-visited node that is not the immediate parent indicates a cycle (or use DSU). In a directed graph, an edge to an already-visited node only forms a cycle if that node is currently on the active recursion stack (`state == VISITING`), or if Kahn's topological sort processes fewer than V vertices.",
            },
          ],
          practiceProblems: [
            {
              title: "Course Schedule II (Topological Sort)",
              difficulty: "Medium",
              url: "https://leetcode.com/problems/course-schedule-ii/",
              platform: "LeetCode",
            },
            {
              title: "Network Delay Time (Dijkstra)",
              difficulty: "Medium",
              url: "https://leetcode.com/problems/network-delay-time/",
              platform: "LeetCode",
            },
            {
              title: "Redundant Connection (Union-Find)",
              difficulty: "Medium",
              url: "https://leetcode.com/problems/redundant-connection/",
              platform: "LeetCode",
            },
          ],
        },
      ],
    },
    {
      chapterId: "dsa-ch-8",
      number: 8,
      title: "Chapter 8 — Heaps and Priority Queues",
      estimatedMinutes: 35,
      summary:
        "Master Min-Heap and Max-Heap internals, Top-K element selection in O(n log k), Two-Heaps median maintenance, and K-way merge.",
      revisionSummary: [
        "To find the K LARGEST elements, maintain a MIN-HEAP of size K so you evict the smallest candidate in O(log K).",
        "To find the K SMALLEST elements, maintain a MAX-HEAP of size K.",
      ],
      topics: [
        {
          topicId: "dsa-ch8-t1",
          title: "Min/Max Heaps, Top-K Elements & K-Way Merge",
          definition:
            "A binary heap is a complete binary tree stored in an array (`left = 2*i + 1, right = 2*i + 2`) where each parent dominates its children.",
          intuition:
            "Sorting all n elements takes O(n log n) when you only care about the top k. Keeping a priority queue capped at size k reduces complexity to O(n log k).",
          explanation:
            "Java's `PriorityQueue` is a Min-Heap by default. Use `new PriorityQueue<>(Comparator.reverseOrder())` for a Max-Heap. In K-Way Merge (merging K sorted lists/arrays), push the head of each non-empty list into a Min-Heap of size K, poll the smallest, and push its next node.",
          codeLanguage: "java",
          codeExample: `import java.util.*;

public class HeapPatterns {
    // Kth Largest Element using Min-Heap of size K — O(n log k) Time, O(k) Space
    public static int findKthLargest(int[] nums, int k) {
        PriorityQueue<Integer> minHeap = new PriorityQueue<>(k);
        for (int num : nums) {
            minHeap.offer(num);
            if (minHeap.size() > k) {
                minHeap.poll();
            }
        }
        return minHeap.peek();
    }
}`,
          timeComplexity: "O(n log k) for Top-K; O(N log k) for K-Way Merge of N total items",
          spaceComplexity: "O(k) heap space",
          commonMistakes: [
            "Using `(a, b) -> b - a` as a comparator instead of `Integer.compare(b, a)`, which overflows when comparing negative and positive extremes.",
          ],
          interviewQuestions: [
            {
              question:
                "When is a Min-Heap of size K preferable to Quickselect O(n) average for Top-K?",
              answer:
                "When data arrives as an unbounded real-time stream or when you cannot mutate the input array in memory, a size-K Min-Heap uses only O(K) memory and O(log K) per element.",
            },
          ],
          practiceProblems: [
            {
              title: "Kth Largest Element in an Array",
              difficulty: "Medium",
              url: "https://leetcode.com/problems/kth-largest-element-in-an-array/",
              platform: "LeetCode",
            },
            {
              title: "Merge k Sorted Lists",
              difficulty: "Hard",
              url: "https://leetcode.com/problems/merge-k-sorted-lists/",
              platform: "LeetCode",
            },
          ],
        },
      ],
    },
    {
      chapterId: "dsa-ch-9",
      number: 9,
      title: "Chapter 9 — Greedy Algorithms",
      estimatedMinutes: 35,
      summary:
        "Master the greedy choice property, exchange arguments, interval scheduling, activity selection, and jump/reachability patterns.",
      revisionSummary: [
        "To select the maximum number of non-overlapping intervals, sort by EARLIEST END TIME, not earliest start time.",
        "To merge overlapping intervals, sort by EARLIEST START TIME.",
      ],
      topics: [
        {
          topicId: "dsa-ch9-t1",
          title: "Greedy Choice Property & Interval Scheduling",
          definition:
            "A greedy algorithm builds a globally optimal solution by making the locally optimal choice at each step without backtracking.",
          intuition:
            "Finishing the current interval as early as possible leaves the maximum remaining timeline for subsequent intervals (provable via an exchange argument).",
          explanation:
            "In Non-Overlapping Intervals (Activity Selection), sort intervals by `a[1] < b[1]` using `Integer.compare(a[1], b[1])`. Track `prevEnd`: if `curr[0] >= prevEnd`, keep the interval and update `prevEnd = curr[1]`; otherwise, remove the overlapping interval.",
          codeLanguage: "java",
          codeExample: `import java.util.*;

public class GreedyPatterns {
    // Minimum Intervals to Remove to Make Rest Non-Overlapping — O(n log n)
    public static int eraseOverlapIntervals(int[][] intervals) {
        if (intervals.length == 0) return 0;
        Arrays.sort(intervals, (a, b) -> Integer.compare(a[1], b[1]));
        int kept = 1;
        int prevEnd = intervals[0][1];
        for (int i = 1; i < intervals.length; i++) {
            if (intervals[i][0] >= prevEnd) {
                kept++;
                prevEnd = intervals[i][1];
            }
        }
        return intervals.length - kept;
    }
}`,
          timeComplexity: "O(n log n) dominated by sorting",
          spaceComplexity: "O(1) auxiliary space beyond sorting",
          commonMistakes: [
            "Sorting by start time instead of end time when maximizing non-overlapping intervals (one long interval starting at 0 blocks 10 short intervals).",
          ],
          interviewQuestions: [
            {
              question:
                "How do you know whether an optimization problem can be solved greedily vs requiring Dynamic Programming?",
              answer:
                "Try to construct a counterexample where the locally best choice blocks a better future combination (e.g., coins `{1, 3, 4}` for target `6`: greedy picks `4+1+1` (3 coins) instead of `3+3` (2 coins)). If no exchange argument holds, use DP.",
            },
          ],
          practiceProblems: [
            {
              title: "Non-overlapping Intervals",
              difficulty: "Medium",
              url: "https://leetcode.com/problems/non-overlapping-intervals/",
              platform: "LeetCode",
            },
            {
              title: "Jump Game",
              difficulty: "Medium",
              url: "https://leetcode.com/problems/jump-game/",
              platform: "LeetCode",
            },
          ],
        },
      ],
    },
    {
      chapterId: "dsa-ch-10",
      number: 10,
      title: "Chapter 10 — Backtracking",
      estimatedMinutes: 45,
      summary:
        "Master decision-tree recursion, subsets, permutations, combination sum, N-Queens, and duplicate-skipping pruning.",
      revisionSummary: [
        "Every backtracking step follows Choose -> Explore -> Un-choose (`path.add(x); dfs(...); path.remove(path.size() - 1)`).",
        "Always copy the current list (`new ArrayList<>(path)`) when adding to `result`.",
      ],
      topics: [
        {
          topicId: "dsa-ch10-t1",
          title: "Subsets, Permutations, Combination Sum, N-Queens & Pruning",
          definition:
            "Backtracking systematically searches the state space tree and prunes branches as soon as a constraint is violated.",
          intuition:
            "Sort the input first when duplicates exist so you can skip identical sibling branches with `if (i > start && nums[i] == nums[i - 1]) continue;`.",
          explanation:
            "In Combination Sum, pass `i` (if elements can be reused) or `i + 1` (if each element can be used once). In N-Queens, track occupied columns, main diagonals (`row - col + n`), and anti-diagonals (`row + col`) in boolean arrays for O(1) validity checks.",
          codeLanguage: "java",
          codeExample: `import java.util.*;

public class BacktrackingPatterns {
    public static List<List<Integer>> combinationSum(int[] candidates, int target) {
        Arrays.sort(candidates);
        List<List<Integer>> res = new ArrayList<>();
        backtrack(candidates, target, 0, new ArrayList<>(), res);
        return res;
    }

    private static void backtrack(int[] cand, int rem, int start, List<Integer> path, List<List<Integer>> res) {
        if (rem == 0) {
            res.add(new ArrayList<>(path));
            return;
        }
        for (int i = start; i < cand.length; i++) {
            if (cand[i] > rem) break; // Prune remaining sorted candidates
            path.add(cand[i]);
            backtrack(cand, rem - cand[i], i, path, res);
            path.remove(path.size() - 1);
        }
    }
}`,
          timeComplexity: "Subsets: O(n * 2^n); Permutations: O(n * n!)",
          spaceComplexity: "O(n) recursion depth",
          commonMistakes: [
            "Adding `res.add(path)` instead of `res.add(new ArrayList<>(path))`, which results in an array of empty lists at the end of recursion.",
          ],
          interviewQuestions: [
            {
              question:
                "How do you avoid generating duplicate subsets when the input array contains duplicate numbers?",
              answer:
                "Sort the array first, and at each recursion level skip any element that equals its previous sibling at the same tree depth: `if (i > start && nums[i] == nums[i - 1]) continue;`.",
            },
          ],
          practiceProblems: [
            {
              title: "Subsets II",
              difficulty: "Medium",
              url: "https://leetcode.com/problems/subsets-ii/",
              platform: "LeetCode",
            },
            {
              title: "Combination Sum",
              difficulty: "Medium",
              url: "https://leetcode.com/problems/combination-sum/",
              platform: "LeetCode",
            },
            {
              title: "N-Queens",
              difficulty: "Hard",
              url: "https://leetcode.com/problems/n-queens/",
              platform: "LeetCode",
            },
          ],
        },
      ],
    },
    {
      chapterId: "dsa-ch-11",
      number: 11,
      title: "Chapter 11 — Dynamic Programming",
      estimatedMinutes: 70,
      summary:
        "Master top-down memoization, bottom-up tabulation, state & transition design, 1D/2D DP, 0/1 & Unbounded Knapsack, LIS, LCS, Grid DP, and Partition DP.",
      revisionSummary: [
        "0/1 Knapsack (each item used at most once) iterates capacity BACKWARD (`w = W down to weight`). Unbounded Knapsack (unlimited reuse) iterates capacity FORWARD.",
        "Always define: (1) What `dp[state]` represents in plain English, (2) The recurrence transition, (3) Base cases, and (4) Topological iteration order.",
      ],
      topics: [
        {
          topicId: "dsa-ch11-t1",
          title: "Memoization, Tabulation, Knapsack, LIS, LCS, Grid & Partition DP",
          definition:
            "Dynamic Programming solves problems with overlapping subproblems and optimal substructure by caching subproblem answers.",
          intuition:
            "If recursive backtracking visits the exact same `(index, remainingCapacity)` state thousands of times, storing the result in a table collapses exponential O(2^n) time into polynomial O(n * W) time.",
          explanation:
            "1. 1D DP: House Robber (`dp[i] = max(dp[i-1], dp[i-2] + nums[i])`).\n2. 0/1 Knapsack / Partition Equal Subset Sum: `dp[w] = dp[w] || dp[w - num]` iterating `w` from `target` down to `num`.\n3. Longest Common Subsequence (LCS): `if (s1[i]==s2[j]) dp[i][j] = 1 + dp[i-1][j-1]; else max(dp[i-1][j], dp[i][j-1])`.\n4. Longest Increasing Subsequence (LIS): O(n log n) patience sorting with binary search on `tails`.",
          codeLanguage: "java",
          codeExample: `import java.util.*;

public class DynamicProgrammingPatterns {
    // 1. 0/1 Knapsack — Partition Equal Subset Sum O(n * target)
    public static boolean canPartition(int[] nums) {
        int sum = 0;
        for (int x : nums) sum += x;
        if (sum % 2 != 0) return false;
        int target = sum / 2;
        boolean[] dp = new boolean[target + 1];
        dp[0] = true;
        for (int num : nums) {
            for (int w = target; w >= num; w--) {
                dp[w] = dp[w] || dp[w - num];
            }
        }
        return dp[target];
    }

    // 2. Longest Common Subsequence (2D DP) — O(m * n)
    public static int longestCommonSubsequence(String a, String b) {
        int m = a.length(), n = b.length();
        int[][] dp = new int[m + 1][n + 1];
        for (int i = 1; i <= m; i++) {
            for (int j = 1; j <= n; j++) {
                if (a.charAt(i - 1) == b.charAt(j - 1)) {
                    dp[i][j] = 1 + dp[i - 1][j - 1];
                } else {
                    dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
                }
            }
        }
        return dp[m][n];
    }

    // 3. Longest Increasing Subsequence — O(n log n) Binary Search on Tails
    public static int lengthOfLIS(int[] nums) {
        int[] tails = new int[nums.length];
        int size = 0;
        for (int x : nums) {
            int i = Arrays.binarySearch(tails, 0, size, x);
            if (i < 0) i = -(i + 1);
            tails[i] = x;
            if (i == size) size++;
        }
        return size;
    }
}`,
          timeComplexity: "Knapsack: O(n * W); LCS: O(m * n); LIS: O(n log n)",
          spaceComplexity: "O(W) 1D space-optimized Knapsack; O(min(m, n)) space-optimized LCS",
          commonMistakes: [
            "Iterating capacity forward (`w = num to target`) in 0/1 Knapsack, which allows the same item to be picked multiple times in a single row.",
          ],
          interviewQuestions: [
            {
              question:
                "Compare Top-Down Memoization and Bottom-Up Tabulation in interviews.",
              answer:
                "Top-Down only computes reachable states and mirrors natural recursion, but incurs recursion stack overhead. Bottom-Up eliminates recursion overhead and allows rolling-array space optimization (e.g., O(m*n) -> O(n)).",
            },
          ],
          practiceProblems: [
            {
              title: "Coin Change",
              difficulty: "Medium",
              url: "https://leetcode.com/problems/coin-change/",
              platform: "LeetCode",
            },
            {
              title: "Longest Common Subsequence",
              difficulty: "Medium",
              url: "https://leetcode.com/problems/longest-common-subsequence/",
              platform: "LeetCode",
            },
            {
              title: "Longest Increasing Subsequence",
              difficulty: "Medium",
              url: "https://leetcode.com/problems/longest-increasing-subsequence/",
              platform: "LeetCode",
            },
          ],
        },
      ],
      quiz: {
        quizId: "dsa-ch11-quiz",
        title: "Dynamic Programming Mastery Quiz",
        questions: [
          {
            id: "q1",
            type: "conceptual",
            prompt:
              "When space-optimizing 0/1 Knapsack to a single 1D array `dp[0..W]`, why must the inner capacity loop iterate backward from `W` down to `weight[i]`?",
            options: [
              "To prevent integer overflow",
              "So `dp[w - weight[i]]` still holds the value from the previous item row `i - 1` rather than reusing item `i` multiple times",
              "Because Java arrays iterate faster backward",
              "To handle negative weights",
            ],
            correctIndex: 1,
            topic: "0/1 Knapsack",
            explanation:
              "Iterating backward ensures `dp[w - weight[i]]` has not yet been updated using item `i`, enforcing the 0/1 single-use constraint.",
          },
        ],
      },
    },
    {
      chapterId: "dsa-ch-12",
      number: 12,
      title: "Chapter 12 — Advanced Interview Patterns",
      estimatedMinutes: 50,
      summary:
        "Master Bit Manipulation, Prefix Tries, Segment Trees, Fenwick Trees (Binary Indexed Trees), and Binary Lifting for LCA.",
      revisionSummary: [
        "`x & (x - 1)` clears the lowest set bit; `x & -x` isolates the lowest set bit (core of Fenwick Tree).",
        "Use a Trie for O(L) prefix autocomplete and Word Search II; use Fenwick/Segment Trees for O(log n) mutable range queries.",
      ],
      topics: [
        {
          topicId: "dsa-ch12-t1",
          title: "Bit Manipulation, Trie, Segment Tree, Fenwick Tree & Binary Lifting",
          definition:
            "Specialized structures optimize prefix matching (Trie), mutable range aggregates (Fenwick/Segment Tree), and O(log n) tree ancestor jumps (Binary Lifting).",
          intuition:
            "Any integer jump k can be decomposed into powers of two (Binary Lifting `up[u][j]`), and any prefix range `[1..i]` can be decomposed into O(log n) power-of-two intervals via `i -= i & -i` (Fenwick Tree).",
          explanation:
            "A Trie stores a 26-way child array per character node. A Fenwick Tree updates `i += i & -i` and queries prefix sum `i -= i & -i` in O(log n) time and O(n) space.",
          codeLanguage: "java",
          codeExample: `public class AdvancedStructures {
    // 1. Prefix Trie — O(L) insert/search
    public static class TrieNode {
        TrieNode[] children = new TrieNode[26];
        boolean isWord;
    }

    // 2. Fenwick Tree (Binary Indexed Tree) — O(log n) Point Update & Prefix Sum
    public static class FenwickTree {
        private final int[] bit;
        public FenwickTree(int n) { this.bit = new int[n + 1]; }
        public void add(int idx1Based, int delta) {
            for (int i = idx1Based; i < bit.length; i += i & -i) bit[i] += delta;
        }
        public int prefixSum(int idx1Based) {
            int sum = 0;
            for (int i = idx1Based; i > 0; i -= i & -i) sum += bit[i];
            return sum;
        }
    }
}`,
          timeComplexity: "Trie: O(L); Fenwick/Segment Tree: O(log n); Binary Lifting LCA: O(log V)",
          spaceComplexity: "Fenwick: O(n); Segment Tree: O(4n); Binary Lifting: O(V log V)",
          commonMistakes: [
            "Passing a 0-based index into a Fenwick Tree `add(0, delta)`, causing an infinite loop because `0 + (0 & -0) == 0`.",
          ],
          interviewQuestions: [
            {
              question:
                "When do you need a Segment Tree instead of a Fenwick Tree?",
              answer:
                "Fenwick Trees require an invertible operation (like addition/XOR) to compute `range(L, R) = prefix(R) - prefix(L - 1)`. Non-invertible range queries like Range Minimum/Maximum Query (RMQ) with updates or lazy range updates require a Segment Tree.",
            },
          ],
          practiceProblems: [
            {
              title: "Implement Trie (Prefix Tree)",
              difficulty: "Medium",
              url: "https://leetcode.com/problems/implement-trie-prefix-tree/",
              platform: "LeetCode",
            },
            {
              title: "Range Sum Query - Mutable",
              difficulty: "Medium",
              url: "https://leetcode.com/problems/range-sum-query-mutable/",
              platform: "LeetCode",
            },
          ],
        },
      ],
    },
  ],
  questionBank: [
    {
      questionId: "dsa-qb-1",
      difficulty: "Beginner",
      topic: "Hashing & Arrays",
      question:
        "Explain how to find two numbers in an unsorted array that add up to a target sum in O(n) time, and why a single-pass HashMap works.",
      expectedConcepts: ["HashMap", "Complement Lookup", "O(n) Time Complexity", "Single Pass"],
      explanation:
        "As you iterate through `nums`, compute `complement = target - nums[i]`. Check if `complement` is already in the `HashMap` before inserting `(nums[i], i)` so an element is never paired with itself.",
      sampleAnswer:
        "Use a `HashMap<Integer, Integer>` mapping each seen value to its index. For each index `i`, check `map.containsKey(target - nums[i])`. If present, return `[map.get(target - nums[i]), i]`; otherwise store `map.put(nums[i], i)`. This achieves O(n) time and O(n) space.",
      followUpQuestions: [
        "How would your approach change if the input array were already sorted and O(1) extra space were required?",
      ],
    },
    {
      questionId: "dsa-qb-2",
      difficulty: "Intermediate",
      topic: "Graphs & Topological Sort",
      question:
        "Given n courses and prerequisite pairs, how do you determine a valid course completion order and detect circular dependencies?",
      expectedConcepts: ["Directed Graph", "Indegree Array", "Kahn's Algorithm", "Cycle Detection"],
      explanation:
        "Build a directed adjacency list `prereq -> course` and an `indegree` array. Enqueue all 0-indegree courses and decrement neighbor indegrees on poll.",
      sampleAnswer:
        "Use Kahn's BFS topological sort: compute indegrees for all n courses, push all courses with indegree 0 into a queue, and pop courses into the result array while decrementing dependent courses' indegrees. If the result contains all n courses, return it; otherwise a cycle exists.",
      followUpQuestions: [
        "How would you compute the minimum number of semesters required if you can take unlimited independent courses per semester?",
      ],
    },
    {
      questionId: "dsa-qb-3",
      difficulty: "Advanced",
      topic: "Dynamic Programming & Heaps",
      question:
        "Explain how to solve Sliding Window Maximum in O(n) time using a Monotonic Deque instead of an O(n log k) Heap.",
      expectedConcepts: ["ArrayDeque", "Monotonic Decreasing Queue", "Amortized O(1)", "Window Eviction"],
      explanation:
        "A decreasing deque of indices evicts out-of-window indices from the front and pops smaller elements from the back before inserting the current index.",
      sampleAnswer:
        "Maintain an `ArrayDeque<Integer>` of indices whose values are strictly decreasing. At index `i`, remove front if `dq.peekFirst() <= i - k`, then remove from back while `nums[dq.peekLast()] <= nums[i]`, then push `i`. The maximum for the window ending at `i` is `nums[dq.peekFirst()]`. Each index enters and leaves the deque once, yielding O(n) time.",
      followUpQuestions: [
        "How would you design a queue that supports `push`, `pop`, and `getMax` in O(1) amortized time?",
      ],
    },
  ],
};
