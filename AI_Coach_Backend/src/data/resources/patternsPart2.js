/**
 * TOP 50 INTERVIEW PATTERNS — PART 2 (Patterns 28–50, Chapters 5–8)
 * Categories:
 * 5. Heap and Advanced Structures (Patterns 28–33)
 * 6. Recursion and Backtracking (Patterns 34–37)
 * 7. Dynamic Programming (Patterns 38–45)
 * 8. Other Important Patterns (Patterns 46–50)
 */

import { buildPatternTopic } from "./patternsPart1.js";

export const patternsChaptersPart2 = [
  {
    chapterId: "pat-ch-5",
    number: 5,
    title: "Chapter 5 — Heap and Advanced Structures (Patterns 28–33)",
    estimatedMinutes: 60,
    summary:
      "Patterns 28–33: Top K Elements, Two Heaps, K-way Merge, Prefix Trie, Segment Tree, and Fenwick Tree (Binary Indexed Tree).",
    revisionSummary: [
      "Patterns 28–33 maintain running extrema over streams (Top-K, Two Heaps, K-way Merge), prefix dictionaries (Trie), and logarithmic range updates/queries (Segment & Fenwick Trees).",
    ],
    topics: [
      buildPatternTopic({
        num: 28,
        chapterNum: 5,
        name: "Top K Elements",
        difficulty: "Medium",
        whenToRecognize:
          "Finding K largest, K smallest, K most frequent elements, or K closest points to origin.",
        intuition:
          "Maintain a Min-Heap of size K for K largest (or Max-Heap of size K for K smallest) so you evict dominated elements in O(log K) instead of sorting all N items.",
        steps: [
          "Create a `PriorityQueue` of capacity `k`.",
          "Offer each item; if `heap.size() > k`, `heap.poll()`.",
          "Remaining `k` items in the heap are the Top-K.",
        ],
        pseudocode: `for x in items:
  minHeap.offer(x)
  if minHeap.size() > k: minHeap.poll()
return minHeap`,
        javaCode: `import java.util.*;

public class Pattern28TopK {
    public static int[] topKFrequent(int[] nums, int k) {
        Map<Integer, Integer> freq = new HashMap<>();
        for (int x : nums) freq.put(x, freq.getOrDefault(x, 0) + 1);
        PriorityQueue<Integer> pq = new PriorityQueue<>(Comparator.comparingInt(freq::get));
        for (int key : freq.keySet()) {
            pq.offer(key);
            if (pq.size() > k) pq.poll();
        }
        int[] res = new int[k];
        for (int i = k - 1; i >= 0; i--) res[i] = pq.poll();
        return res;
    }
}`,
        timeComplexity: "O(N log K) with Heap or O(N) with Bucket Sort / Quickselect",
        spaceComplexity: "O(N) frequency map + O(K) heap",
        commonMistakes: ["Using a Max-Heap of size N instead of a Min-Heap bounded at size K."],
        variations: ["Kth Largest Element", "Top K Frequent Elements", "K Closest Points to Origin"],
        problems: [
          ["Top K Frequent Elements", "Medium", "top-k-frequent-elements"],
          ["Kth Largest Element in an Array", "Medium", "kth-largest-element-in-an-array"],
          ["K Closest Points to Origin", "Medium", "k-closest-points-to-origin"],
        ],
      }),
      buildPatternTopic({
        num: 29,
        chapterNum: 5,
        name: "Two Heaps",
        difficulty: "Hard",
        whenToRecognize:
          "Finding the running median of a data stream, Sliding Window Median, or IPO capital/profit maximization.",
        intuition:
          "Split the seen numbers into a `maxHeap` for the lower half and a `minHeap` for the upper half, keeping their sizes balanced within 1.",
        steps: [
          "Push new number to `lowerMaxHeap`, then move `lowerMaxHeap.poll()` to `upperMinHeap`.",
          "If `upperMinHeap.size() > lowerMaxHeap.size()`, move `upperMinHeap.poll()` back to `lowerMaxHeap`.",
          "Median is `lowerMaxHeap.peek()` (odd count) or average of both tops (even count).",
        ],
        pseudocode: `lower.offer(num); upper.offer(lower.poll())
if upper.size() > lower.size(): lower.offer(upper.poll())
median = lower.size() > upper.size() ? lower.peek() : (lower.peek() + upper.peek()) / 2.0`,
        javaCode: `import java.util.*;

public class Pattern29TwoHeaps {
    private final PriorityQueue<Integer> lower = new PriorityQueue<>(Comparator.reverseOrder());
    private final PriorityQueue<Integer> upper = new PriorityQueue<>();

    public void addNum(int num) {
        lower.offer(num);
        upper.offer(lower.poll());
        if (upper.size() > lower.size()) lower.offer(upper.poll());
    }

    public double findMedian() {
        return lower.size() > upper.size() ? lower.peek() : (lower.peek() + upper.peek()) / 2.0;
    }
}`,
        timeComplexity: "O(log N) per insertion, O(1) median query",
        spaceComplexity: "O(N)",
        commonMistakes: ["Inserting directly into `upper` without routing through `lower` first, breaking the ordering invariant `max(lower) <= min(upper)`."],
        variations: ["Find Median from Data Stream", "Sliding Window Median", "IPO Capital/Profit Two Heaps"],
        problems: [
          ["Find Median from Data Stream", "Hard", "find-median-from-data-stream"],
          ["Sliding Window Median", "Hard", "sliding-window-median"],
          ["IPO", "Hard", "ipo"],
        ],
      }),
      buildPatternTopic({
        num: 30,
        chapterNum: 5,
        name: "K-way Merge",
        difficulty: "Medium–Hard",
        whenToRecognize:
          "Merging K sorted linked lists/arrays, Kth Smallest Element in a Sorted Matrix, or Smallest Range Covering Elements from K Lists.",
        intuition:
          "The globally next smallest element among K sorted streams must be one of the K current stream heads; a Min-Heap of size K finds it in O(log K).",
        steps: [
          "Push the first element of each of the K non-empty sorted lists into a Min-Heap.",
          "Poll the minimum entry `(val, listIdx, elemIdx)` and push `(listIdx, elemIdx + 1)` if available.",
        ],
        pseudocode: `for each list i: pq.offer(head of list i)
while pq:
  node = pq.poll(); append(node)
  if node.next: pq.offer(node.next)`,
        javaCode: `import java.util.*;

public class Pattern30KWayMerge {
    public static class ListNode { int val; ListNode next; }

    public static ListNode mergeKLists(ListNode[] lists) {
        PriorityQueue<ListNode> pq = new PriorityQueue<>(Comparator.comparingInt(a -> a.val));
        for (ListNode node : lists) if (node != null) pq.offer(node);
        ListNode dummy = new ListNode(), tail = dummy;
        while (!pq.isEmpty()) {
            ListNode min = pq.poll();
            tail.next = min;
            tail = tail.next;
            if (min.next != null) pq.offer(min.next);
        }
        return dummy.next;
    }
}`,
        timeComplexity: "O(N log K) where N is total elements across K lists",
        spaceComplexity: "O(K) heap",
        commonMistakes: ["Pushing `null` list heads into `PriorityQueue` (which throws `NullPointerException`)."],
        variations: ["Merge k Sorted Lists", "Kth Smallest in Sorted Matrix", "Smallest Range From K Lists"],
        problems: [
          ["Merge k Sorted Lists", "Hard", "merge-k-sorted-lists"],
          ["Kth Smallest Element in a Sorted Matrix", "Medium", "kth-smallest-element-in-a-sorted-matrix"],
          ["Smallest Range Covering Elements from K Lists", "Hard", "smallest-range-covering-elements-from-k-lists"],
        ],
      }),
      buildPatternTopic({
        num: 31,
        chapterNum: 5,
        name: "Trie (Prefix Tree)",
        difficulty: "Medium–Hard",
        whenToRecognize:
          "Autocomplete prefix matching, Word Search II on a 2D board, Replace Words, or Maximum XOR of Two Numbers (Bitwise Trie).",
        intuition:
          "Sharing common character prefixes in a tree reduces searching M words of length L from O(M * L) to a single O(L) walk.",
        steps: [
          "Define `Node { Node[] next = new Node[26]; String word; }`.",
          "Insert words character by character (`c - 'a'`).",
          "Traverse the Trie alongside grid DFS or prefix queries.",
        ],
        pseudocode: `insert(word):
  cur = root
  for ch in word:
    cur = cur.children.computeIfAbsent(ch)
  cur.isWord = true`,
        javaCode: `public class Pattern31Trie {
    private static class Node {
        Node[] next = new Node[26];
        boolean isWord;
    }
    private final Node root = new Node();

    public void insert(String word) {
        Node cur = root;
        for (int i = 0; i < word.length(); i++) {
            int idx = word.charAt(i) - 'a';
            if (cur.next[idx] == null) cur.next[idx] = new Node();
            cur = cur.next[idx];
        }
        cur.isWord = true;
    }

    public boolean startsWith(String prefix) {
        Node cur = root;
        for (int i = 0; i < prefix.length(); i++) {
            cur = cur.next[prefix.charAt(i) - 'a'];
            if (cur == null) return false;
        }
        return true;
    }
}`,
        timeComplexity: "O(L) per insert/search where L is word length",
        spaceComplexity: "O(total characters across inserted words)",
        commonMistakes: ["Re-running Trie search from the root on every character in Word Search II instead of passing the current `TrieNode` down the DFS."],
        variations: ["Standard Character Trie", "Wildcard `.` DFS Trie", "Bitwise 0/1 XOR Trie"],
        problems: [
          ["Implement Trie (Prefix Tree)", "Medium", "implement-trie-prefix-tree"],
          ["Design Add and Search Words Data Structure", "Medium", "design-add-and-search-words-data-structure"],
          ["Word Search II", "Hard", "word-search-ii"],
        ],
      }),
      buildPatternTopic({
        num: 32,
        chapterNum: 5,
        name: "Segment Tree",
        difficulty: "Hard",
        whenToRecognize:
          "Mutable array range queries (`Range Sum`, `Range Min/Max`, `Range GCD`) interspersed with point or lazy range updates.",
        intuition:
          "A balanced binary tree over array intervals `[tl, tr]` decomposes any query range `[l, r]` into at most `2 * log2(N)` pre-aggregated tree nodes.",
        steps: [
          "Allocate `tree` of size `4 * n`.",
          "Build bottom-up: `tree[node] = merge(tree[2*node], tree[2*node+1])`.",
          "Update and query recursively by splitting at `tm = (tl + tr) / 2`.",
        ],
        pseudocode: `query(node, tl, tr, l, r):
  if l > r: return 0
  if l == tl and r == tr: return tree[node]
  tm = (tl + tr) / 2
  return query(left) + query(right)`,
        javaCode: `public class Pattern32SegmentTree {
    private final int n;
    private final int[] tree;

    public Pattern32SegmentTree(int[] nums) {
        this.n = nums.length;
        this.tree = new int[4 * n];
        if (n > 0) build(nums, 1, 0, n - 1);
    }

    private void build(int[] nums, int v, int tl, int tr) {
        if (tl == tr) { tree[v] = nums[tl]; return; }
        int tm = (tl + tr) >>> 1;
        build(nums, v * 2, tl, tm);
        build(nums, v * 2 + 1, tm + 1, tr);
        tree[v] = tree[v * 2] + tree[v * 2 + 1];
    }

    public void update(int idx, int val) { update(1, 0, n - 1, idx, val); }
    private void update(int v, int tl, int tr, int idx, int val) {
        if (tl == tr) { tree[v] = val; return; }
        int tm = (tl + tr) >>> 1;
        if (idx <= tm) update(v * 2, tl, tm, idx, val);
        else update(v * 2 + 1, tm + 1, tr, idx, val);
        tree[v] = tree[v * 2] + tree[v * 2 + 1];
    }

    public int sumRange(int l, int r) { return query(1, 0, n - 1, l, r); }
    private int query(int v, int tl, int tr, int l, int r) {
        if (l > r) return 0;
        if (l == tl && r == tr) return tree[v];
        int tm = (tl + tr) >>> 1;
        return query(v * 2, tl, tm, l, Math.min(r, tm))
             + query(v * 2 + 1, tm + 1, tr, Math.max(l, tm + 1), r);
    }
}`,
        timeComplexity: "O(N) build, O(log N) update and range query",
        spaceComplexity: "O(4N)",
        commonMistakes: ["Allocating `2 * n` instead of `4 * n` for a recursive 1-indexed Segment Tree when `n` is not a power of two."],
        variations: ["Point Update + Range Sum/Max", "Lazy Propagation Range Update", "Dynamic Sparse Segment Tree"],
        problems: [
          ["Range Sum Query - Mutable", "Medium", "range-sum-query-mutable"],
          ["Count of Smaller Numbers After Self", "Hard", "count-of-smaller-numbers-after-self"],
          ["My Calendar I", "Medium", "my-calendar-i"],
        ],
      }),
      buildPatternTopic({
        num: 33,
        chapterNum: 5,
        name: "Fenwick Tree (Binary Indexed Tree)",
        difficulty: "Hard",
        whenToRecognize:
          "Point updates + prefix sums, inversion counting (`Count of Smaller Numbers After Self`), or `Reverse Pairs` with coordinate compression.",
        intuition:
          "Using 1-based indexing, `i += i & -i` jumps to parent intervals covering `i`, and `i -= i & -i` strips the lowest set bit to sum prefix `[1..i]` in O(log N).",
        steps: [
          "Allocate `bit = new int[n + 1]` (1-indexed).",
          "`add(i, delta)`: loop `for (; i <= n; i += i & -i) bit[i] += delta;`.",
          "`prefix(i)`: loop `for (; i > 0; i -= i & -i) sum += bit[i];`.",
        ],
        pseudocode: `add(i, delta): while i <= n: bit[i] += delta; i += i & -i
query(i): s = 0; while i > 0: s += bit[i]; i -= i & -i; return s`,
        javaCode: `public class Pattern33FenwickTree {
    private final int[] bit;
    public Pattern33FenwickTree(int n) { this.bit = new int[n + 1]; }
    public void add(int i, int delta) {
        for (; i < bit.length; i += i & -i) bit[i] += delta;
    }
    public int query(int i) {
        int s = 0;
        for (; i > 0; i -= i & -i) s += bit[i];
        return s;
    }
}`,
        timeComplexity: "O(log N) update and prefix query with tiny constant factor",
        spaceComplexity: "O(N)",
        commonMistakes: ["Passing index `0` into `add(0, delta)`, causing an infinite loop."],
        variations: ["Prefix Sum + Point Update", "Coordinate-Compressed Inversion Count", "2D Fenwick Tree"],
        problems: [
          ["Range Sum Query - Mutable", "Medium", "range-sum-query-mutable"],
          ["Count of Smaller Numbers After Self", "Hard", "count-of-smaller-numbers-after-self"],
          ["Reverse Pairs", "Hard", "reverse-pairs"],
        ],
      }),
    ],
  },
  {
    chapterId: "pat-ch-6",
    number: 6,
    title: "Chapter 6 — Recursion and Backtracking (Patterns 34–37)",
    estimatedMinutes: 50,
    summary:
      "Patterns 34–37: Subsets, Permutations, Combination Sum, and Grid Backtracking.",
    revisionSummary: [
      "Patterns 34–37 explore combinatorial state trees using Choose -> Explore -> Un-choose and duplicate-skipping pruning.",
    ],
    topics: [
      buildPatternTopic({
        num: 34,
        chapterNum: 6,
        name: "Subsets (Power Set & Duplicate Pruning)",
        difficulty: "Medium",
        whenToRecognize:
          "Generating all possible subsets (Power Set) of a collection with or without duplicate elements.",
        intuition:
          "At each recursion depth, record a copy of `path`, then iterate `i = start..n-1`, skipping duplicate siblings (`i > start && nums[i] == nums[i-1]`).",
        steps: [
          "Sort `nums` so duplicates are adjacent.",
          "Add `new ArrayList<>(path)` to `res`.",
          "Loop `i = start..n-1`: skip duplicates, add `nums[i]`, recurse with `i + 1`, and backtrack.",
        ],
        pseudocode: `dfs(start, path):
  res.add(copy(path))
  for i in start..n-1:
    if i > start and A[i] == A[i-1]: continue
    path.add(A[i]); dfs(i + 1, path); path.pop()`,
        javaCode: `import java.util.*;

public class Pattern34Subsets {
    public static List<List<Integer>> subsetsWithDup(int[] nums) {
        Arrays.sort(nums);
        List<List<Integer>> res = new ArrayList<>();
        dfs(nums, 0, new ArrayList<>(), res);
        return res;
    }
    private static void dfs(int[] nums, int start, List<Integer> path, List<List<Integer>> res) {
        res.add(new ArrayList<>(path));
        for (int i = start; i < nums.length; i++) {
            if (i > start && nums[i] == nums[i - 1]) continue;
            path.add(nums[i]);
            dfs(nums, i + 1, path, res);
            path.remove(path.size() - 1);
        }
    }
}`,
        timeComplexity: "O(N * 2^N)",
        spaceComplexity: "O(N) recursion stack",
        commonMistakes: ["Writing `i > 0 && nums[i] == nums[i - 1]` instead of `i > start`, which skips valid multi-element subsets."],
        variations: ["Subsets I (Unique)", "Subsets II (With Duplicates)", "Letter Case Permutation"],
        problems: [
          ["Subsets", "Medium", "subsets"],
          ["Subsets II", "Medium", "subsets-ii"],
          ["Letter Case Permutation", "Medium", "letter-case-permutation"],
        ],
      }),
      buildPatternTopic({
        num: 35,
        chapterNum: 6,
        name: "Permutations",
        difficulty: "Medium",
        whenToRecognize:
          "Generating all orderings of elements (`n!` arrangements) with or without duplicate elements.",
        intuition:
          "Unlike Subsets (which pass `start`), Permutations can pick any unused index `0..n-1` at each position, tracked by `boolean[] used`.",
        steps: [
          "Sort `nums` if duplicates exist.",
          "When `path.size() == nums.length`, record `new ArrayList<>(path)`.",
          "Skip if `used[i]` or `(i > 0 && nums[i] == nums[i - 1] && !used[i - 1])`.",
        ],
        pseudocode: `dfs(path):
  if path.size() == n: res.add(copy(path)); return
  for i in 0..n-1:
    if used[i] or (i > 0 and A[i]==A[i-1] and !used[i-1]): continue
    used[i] = true; path.add(A[i]); dfs(path); path.pop(); used[i] = false`,
        javaCode: `import java.util.*;

public class Pattern35Permutations {
    public static List<List<Integer>> permuteUnique(int[] nums) {
        Arrays.sort(nums);
        List<List<Integer>> res = new ArrayList<>();
        dfs(nums, new boolean[nums.length], new ArrayList<>(), res);
        return res;
    }
    private static void dfs(int[] nums, boolean[] used, List<Integer> path, List<List<Integer>> res) {
        if (path.size() == nums.length) { res.add(new ArrayList<>(path)); return; }
        for (int i = 0; i < nums.length; i++) {
            if (used[i] || (i > 0 && nums[i] == nums[i - 1] && !used[i - 1])) continue;
            used[i] = true;
            path.add(nums[i]);
            dfs(nums, used, path, res);
            path.remove(path.size() - 1);
            used[i] = false;
        }
    }
}`,
        timeComplexity: "O(N * N!)",
        spaceComplexity: "O(N)",
        commonMistakes: ["Forgetting `!used[i - 1]` when deduplicating identical elements in Permutations II."],
        variations: ["Permutations I", "Permutations II (With Duplicates)", "Next Permutation (Lexicographic In-Place)"],
        problems: [
          ["Permutations", "Medium", "permutations"],
          ["Permutations II", "Medium", "permutations-ii"],
          ["Next Permutation", "Medium", "next-permutation"],
        ],
      }),
      buildPatternTopic({
        num: 36,
        chapterNum: 6,
        name: "Combination Sum",
        difficulty: "Medium",
        whenToRecognize:
          "Selecting combinations of numbers that add up to `target` (with unlimited reuse or single use) or Palindrome Partitioning.",
        intuition:
          "Sorting candidates allows early pruning (`if (cand[i] > rem) break;`); pass `i` to allow reusing the same element or `i + 1` for single use.",
        steps: [
          "Sort `candidates` ascending.",
          "If `rem == 0`, add `new ArrayList<>(path)`.",
          "Loop `i = start..n-1`: if `cand[i] > rem` break; recurse with `rem - cand[i]`.",
        ],
        pseudocode: `dfs(start, rem, path):
  if rem == 0: res.add(copy(path)); return
  for i in start..n-1:
    if cand[i] > rem: break
    path.add(cand[i]); dfs(i, rem - cand[i], path); path.pop()`,
        javaCode: `import java.util.*;

public class Pattern36CombinationSum {
    public static List<List<Integer>> combinationSum2(int[] candidates, int target) {
        Arrays.sort(candidates);
        List<List<Integer>> res = new ArrayList<>();
        dfs(candidates, target, 0, new ArrayList<>(), res);
        return res;
    }
    private static void dfs(int[] c, int rem, int start, List<Integer> path, List<List<Integer>> res) {
        if (rem == 0) { res.add(new ArrayList<>(path)); return; }
        for (int i = start; i < c.length; i++) {
            if (c[i] > rem) break;
            if (i > start && c[i] == c[i - 1]) continue;
            path.add(c[i]);
            dfs(c, rem - c[i], i + 1, path, res);
            path.remove(path.size() - 1);
        }
    }
}`,
        timeComplexity: "O(2^N) worst case with strong sorting prune",
        spaceComplexity: "O(target / minCandidate)",
        commonMistakes: ["Allowing permutations of the same combination by starting the loop at `0` instead of `start`."],
        variations: ["Unlimited Reuse (Combination Sum I)", "Single Use with Duplicates (Combination Sum II)", "K Numbers Summing to N (Combination Sum III)"],
        problems: [
          ["Combination Sum", "Medium", "combination-sum"],
          ["Combination Sum II", "Medium", "combination-sum-ii"],
          ["Palindrome Partitioning", "Medium", "palindrome-partitioning"],
        ],
      }),
      buildPatternTopic({
        num: 37,
        chapterNum: 6,
        name: "Grid Backtracking",
        difficulty: "Medium–Hard",
        whenToRecognize:
          "Word Search on a 2D character board, N-Queens, Sudoku Solver, or Unique Paths III (visiting every non-obstacle cell).",
        intuition:
          "Mark `board[r][c] = '#'` before recursing into 4 neighbors and restore `board[r][c] = saved` on return so each path tracks its own visited cells in O(1) space.",
        steps: [
          "Check bounds and character match `board[r][c] == word.charAt(idx)`.",
          "Temporarily overwrite `board[r][c] = '#'`, explore 4 neighbors for `idx + 1`, then restore `board[r][c]`.",
        ],
        pseudocode: `dfs(r, c, idx):
  if idx == word.len: return true
  if outOfBounds or board[r][c] != word[idx]: return false
  tmp = board[r][c]; board[r][c] = '#'
  found = any(dfs(nr, nc, idx + 1))
  board[r][c] = tmp; return found`,
        javaCode: `public class Pattern37GridBacktracking {
    public static boolean exist(char[][] board, String word) {
        for (int r = 0; r < board.length; r++) {
            for (int c = 0; c < board[0].length; c++) {
                if (dfs(board, word, r, c, 0)) return true;
            }
        }
        return false;
    }
    private static boolean dfs(char[][] b, String w, int r, int c, int i) {
        if (i == w.length()) return true;
        if (r < 0 || r >= b.length || c < 0 || c >= b[0].length || b[r][c] != w.charAt(i)) return false;
        char saved = b[r][c];
        b[r][c] = '#';
        boolean ok = dfs(b, w, r + 1, c, i + 1) || dfs(b, w, r - 1, c, i + 1)
                  || dfs(b, w, r, c + 1, i + 1) || dfs(b, w, r, c - 1, i + 1);
        b[r][c] = saved;
        return ok;
    }
}`,
        timeComplexity: "O(M * N * 3^L)",
        spaceComplexity: "O(L) recursion stack",
        commonMistakes: ["Forgetting to restore `b[r][c] = saved` when a branch returns `false`."],
        variations: ["Word Search", "N-Queens", "Sudoku Solver"],
        problems: [
          ["Word Search", "Medium", "word-search"],
          ["N-Queens", "Hard", "n-queens"],
          ["Sudoku Solver", "Hard", "sudoku-solver"],
        ],
      }),
    ],
  },
  {
    chapterId: "pat-ch-7",
    number: 7,
    title: "Chapter 7 — Dynamic Programming (Patterns 38–45)",
    estimatedMinutes: 75,
    summary:
      "Patterns 38–45: 1D DP, 2D DP, Knapsack DP, LIS Pattern, LCS Pattern, Grid DP, Partition DP, and State Machine DP.",
    revisionSummary: [
      "Patterns 38–45 cover all 8 canonical Dynamic Programming families asked in coding interviews.",
    ],
    topics: [
      buildPatternTopic({
        num: 38,
        chapterNum: 7,
        name: "1D DP (Fibonacci / House Robber / Decode Ways)",
        difficulty: "Easy–Medium",
        whenToRecognize:
          "Linear sequence decisions where `dp[i]` depends only on a constant number of preceding states (`dp[i-1]`, `dp[i-2]`).",
        intuition:
          "When `dp[i]` only reads `dp[i-1]` and `dp[i-2]`, two rolling scalar variables `prev2` and `prev1` reduce space from O(N) to O(1).",
        steps: [
          "Define `dp[i]` as the optimal answer for prefix `0..i`.",
          "Write transition `curr = Math.max(prev1, prev2 + nums[i])`.",
          "Roll `prev2 = prev1; prev1 = curr`.",
        ],
        pseudocode: `prev2 = 0, prev1 = 0
for x in nums:
  curr = max(prev1, prev2 + x)
  prev2 = prev1; prev1 = curr`,
        javaCode: `public class Pattern38OneDimDP {
    public static int rob(int[] nums) {
        int prev2 = 0, prev1 = 0;
        for (int x : nums) {
            int curr = Math.max(prev1, prev2 + x);
            prev2 = prev1;
            prev1 = curr;
        }
        return prev1;
    }
}`,
        timeComplexity: "O(N)",
        spaceComplexity: "O(1)",
        commonMistakes: ["In House Robber II (circular street), forgetting to take `max(rob(0..n-2), rob(1..n-1))`."],
        variations: ["Climbing Stairs", "House Robber I & II", "Decode Ways"],
        problems: [
          ["House Robber", "Medium", "house-robber"],
          ["House Robber II", "Medium", "house-robber-ii"],
          ["Decode Ways", "Medium", "decode-ways"],
        ],
      }),
      buildPatternTopic({
        num: 39,
        chapterNum: 7,
        name: "2D DP (Edit Distance & String Matching)",
        difficulty: "Medium–Hard",
        whenToRecognize:
          "Transforming string `A` into string `B`, counting Distinct Subsequences, or Interleaving String.",
        intuition:
          "`dp[i][j]` solves the problem for prefixes `A[0..i-1]` and `B[0..j-1]`, transitioning from `(i-1, j-1)` (match/replace), `(i-1, j)` (delete), and `(i, j-1)` (insert).",
        steps: [
          "Initialize base cases `dp[i][0] = i` and `dp[0][j] = j`.",
          "If characters match, `dp[i][j] = dp[i-1][j-1]`.",
          "Else `1 + min(dp[i-1][j-1], min(dp[i-1][j], dp[i][j-1]))`.",
        ],
        pseudocode: `if A[i-1] == B[j-1]: dp[i][j] = dp[i-1][j-1]
else: dp[i][j] = 1 + min(dp[i-1][j-1], dp[i-1][j], dp[i][j-1])`,
        javaCode: `public class Pattern39EditDistance {
    public static int minDistance(String w1, String w2) {
        int m = w1.length(), n = w2.length();
        int[][] dp = new int[m + 1][n + 1];
        for (int i = 0; i <= m; i++) dp[i][0] = i;
        for (int j = 0; j <= n; j++) dp[0][j] = j;
        for (int i = 1; i <= m; i++) {
            for (int j = 1; j <= n; j++) {
                if (w1.charAt(i - 1) == w2.charAt(j - 1)) dp[i][j] = dp[i - 1][j - 1];
                else dp[i][j] = 1 + Math.min(dp[i - 1][j - 1], Math.min(dp[i - 1][j], dp[i][j - 1]));
            }
        }
        return dp[m][n];
    }
}`,
        timeComplexity: "O(M * N)",
        spaceComplexity: "O(M * N) or O(N) rolling row",
        commonMistakes: ["Leaving `dp[i][0]` and `dp[0][j]` as 0 instead of initializing them to `i` and `j` deletions/insertions."],
        variations: ["Edit Distance", "Distinct Subsequences", "Interleaving String"],
        problems: [
          ["Edit Distance", "Medium", "edit-distance"],
          ["Distinct Subsequences", "Hard", "distinct-subsequences"],
          ["Interleaving String", "Medium", "interleaving-string"],
        ],
      }),
      buildPatternTopic({
        num: 40,
        chapterNum: 7,
        name: "Knapsack DP (0/1 & Unbounded)",
        difficulty: "Medium",
        whenToRecognize:
          "Subset sum targets, Coin Change (min coins or number of combinations), Target Sum (`+/-` signs), or Ones and Zeroes.",
        intuition:
          "0/1 Knapsack iterates capacity backward (`w = W..coin`) so each item is used at most once; Unbounded Knapsack iterates forward (`w = coin..W`) to allow unlimited reuse.",
        steps: [
          "Allocate `dp[amount + 1]` initialized to `amount + 1` with `dp[0] = 0`.",
          "For each `coin`, loop `w = coin..amount`: `dp[w] = Math.min(dp[w], dp[w - coin] + 1)`.",
        ],
        pseudocode: `dp[0] = 0, dp[1..W] = INF
for coin in coins:
  for w in coin..W:
    dp[w] = min(dp[w], dp[w - coin] + 1)`,
        javaCode: `import java.util.*;

public class Pattern40KnapsackDP {
    public static int coinChange(int[] coins, int amount) {
        int[] dp = new int[amount + 1];
        Arrays.fill(dp, amount + 1);
        dp[0] = 0;
        for (int coin : coins) {
            for (int w = coin; w <= amount; w++) {
                dp[w] = Math.min(dp[w], dp[w - coin] + 1);
            }
        }
        return dp[amount] > amount ? -1 : dp[amount];
    }
}`,
        timeComplexity: "O(N * W)",
        spaceComplexity: "O(W)",
        commonMistakes: ["In Coin Change II (counting combinations, not permutations), putting the `amount` loop outside the `coins` loop, which counts `{1, 2}` and `{2, 1}` as two different ways."],
        variations: ["0/1 Subset Sum", "Unbounded Coin Change", "Target Sum (+/- Expression)"],
        problems: [
          ["Coin Change", "Medium", "coin-change"],
          ["Coin Change II", "Medium", "coin-change-ii"],
          ["Partition Equal Subset Sum", "Medium", "partition-equal-subset-sum"],
        ],
      }),
      buildPatternTopic({
        num: 41,
        chapterNum: 7,
        name: "LIS Pattern (Longest Increasing Subsequence)",
        difficulty: "Medium–Hard",
        whenToRecognize:
          "Longest Increasing Subsequence, Russian Doll Envelopes, Largest Divisible Subset, or Longest String Chain.",
        intuition:
          "Maintain `tails[len]` as the smallest possible tail value of an increasing subsequence of length `len + 1`; `tails` is always sorted, allowing O(log N) binary search.",
        steps: [
          "For each `x` in `nums`, binary search the first index `i` in `tails[0..size)` where `tails[i] >= x`.",
          "Set `tails[i] = x` and if `i == size` increment `size++`.",
        ],
        pseudocode: `for x in nums:
  i = lowerBound(tails, 0, size, x)
  tails[i] = x
  if i == size: size++`,
        javaCode: `import java.util.*;

public class Pattern41LIS {
    public static int maxEnvelopes(int[][] envelopes) {
        // Sort by width ASC, and on tie by height DESC so same-width envelopes cannot nest
        Arrays.sort(envelopes, (a, b) -> a[0] != b[0] ? Integer.compare(a[0], b[0]) : Integer.compare(b[1], a[1]));
        int[] tails = new int[envelopes.length];
        int size = 0;
        for (int[] env : envelopes) {
            int i = Arrays.binarySearch(tails, 0, size, env[1]);
            if (i < 0) i = -(i + 1);
            tails[i] = env[1];
            if (i == size) size++;
        }
        return size;
    }
}`,
        timeComplexity: "O(N log N)",
        spaceComplexity: "O(N)",
        commonMistakes: ["In Russian Doll Envelopes, sorting tied widths by height ascending instead of descending."],
        variations: ["Standard O(N log N) LIS", "2D Russian Doll Envelopes", "Largest Divisible Subset"],
        problems: [
          ["Longest Increasing Subsequence", "Medium", "longest-increasing-subsequence"],
          ["Russian Doll Envelopes", "Hard", "russian-doll-envelopes"],
          ["Largest Divisible Subset", "Medium", "largest-divisible-subset"],
        ],
      }),
      buildPatternTopic({
        num: 42,
        chapterNum: 7,
        name: "LCS Pattern (Longest Common Subsequence & Palindromes)",
        difficulty: "Medium",
        whenToRecognize:
          "Longest Common Subsequence, Longest Palindromic Subsequence (`LCS(s, reverse(s))`), or Shortest Common Supersequence.",
        intuition:
          "Matching characters at `(i, j)` extend `1 + dp[i-1][j-1]`; mismatched characters take `max(dp[i-1][j], dp[i][j-1])`.",
        steps: [
          "Create `dp[m + 1][n + 1]`.",
          "Loop `i = 1..m` and `j = 1..n` applying the match/mismatch recurrence.",
        ],
        pseudocode: `if A[i-1] == B[j-1]: dp[i][j] = 1 + dp[i-1][j-1]
else: dp[i][j] = max(dp[i-1][j], dp[i][j-1])`,
        javaCode: `public class Pattern42LCS {
    public static int longestPalindromeSubseq(String s) {
        String rev = new StringBuilder(s).reverse().toString();
        int n = s.length();
        int[] dp = new int[n + 1];
        for (int i = 1; i <= n; i++) {
            int prevDiag = 0;
            for (int j = 1; j <= n; j++) {
                int temp = dp[j];
                if (s.charAt(i - 1) == rev.charAt(j - 1)) dp[j] = 1 + prevDiag;
                else dp[j] = Math.max(dp[j], dp[j - 1]);
                prevDiag = temp;
            }
        }
        return dp[n];
    }
}`,
        timeComplexity: "O(M * N)",
        spaceComplexity: "O(N) space-optimized 1D row",
        commonMistakes: ["Overwriting `dp[j - 1]` in the 1D optimization without saving `prevDiag` (`dp[i-1][j-1]`)."],
        variations: ["Longest Common Subsequence", "Longest Palindromic Subsequence", "Delete Operation for Two Strings"],
        problems: [
          ["Longest Common Subsequence", "Medium", "longest-common-subsequence"],
          ["Longest Palindromic Subsequence", "Medium", "longest-palindromic-subsequence"],
          ["Delete Operation for Two Strings", "Medium", "delete-operation-for-two-strings"],
        ],
      }),
      buildPatternTopic({
        num: 43,
        chapterNum: 7,
        name: "Grid DP",
        difficulty: "Medium",
        whenToRecognize:
          "Unique Paths with Obstacles, Minimum Path Sum, Maximal Square of 1s, or Triangle.",
        intuition:
          "In a grid moving right and down, cell `(r, c)` depends only on `(r - 1, c)` and `(r, c - 1)`. For Maximal Square, `dp[r][c] = 1 + min(top, left, topLeft)`.",
        steps: [
          "Maintain a 1D row `dp[cols]` representing the previous row.",
          "Update `dp[c] = grid[r][c] + Math.min(dp[c], dp[c - 1])`.",
        ],
        pseudocode: `for r in 0..R-1:
  for c in 0..C-1:
    dp[r][c] = grid[r][c] + min(dp[r-1][c], dp[r][c-1])`,
        javaCode: `public class Pattern43GridDP {
    public static int maximalSquare(char[][] matrix) {
        int m = matrix.length, n = matrix[0].length, maxSide = 0;
        int[][] dp = new int[m + 1][n + 1];
        for (int r = 1; r <= m; r++) {
            for (int c = 1; c <= n; c++) {
                if (matrix[r - 1][c - 1] == '1') {
                    dp[r][c] = 1 + Math.min(dp[r - 1][c - 1], Math.min(dp[r - 1][c], dp[r][c - 1]));
                    maxSide = Math.max(maxSide, dp[r][c]);
                }
            }
        }
        return maxSide * maxSide;
    }
}`,
        timeComplexity: "O(M * N)",
        spaceComplexity: "O(M * N) or O(N)",
        commonMistakes: ["Returning `maxSide` instead of `maxSide * maxSide` in Maximal Square."],
        variations: ["Unique Paths II", "Minimum Path Sum", "Maximal Square"],
        problems: [
          ["Minimum Path Sum", "Medium", "minimum-path-sum"],
          ["Unique Paths II", "Medium", "unique-paths-ii"],
          ["Maximal Square", "Medium", "maximal-square"],
        ],
      }),
      buildPatternTopic({
        num: 44,
        chapterNum: 7,
        name: "Partition / Interval DP",
        difficulty: "Medium–Hard",
        whenToRecognize:
          "Word Break, Palindrome Partitioning II, Burst Balloons (`dp[left][right]` trying every last popped balloon `k`), or Minimum Cost to Cut a Stick.",
        intuition:
          "In Interval DP, iterate by increasing interval length `len = 2..n` and try every split point `k` inside `[left, right]`.",
        steps: [
          "For prefix partition (Word Break): `dp[i] = true` if any `dp[j] && dict.contains(s.substring(j, i))`.",
          "For interval DP (Burst Balloons): outer loop on `len`, middle loop on `left`, inner loop on split `k`.",
        ],
        pseudocode: `for len in 2..n:
  for L in 0..n-len:
    R = L + len
    for k in L+1..R-1:
      dp[L][R] = max(dp[L][R], dp[L][k] + dp[k][R] + cost(L, k, R))`,
        javaCode: `import java.util.*;

public class Pattern44PartitionDP {
    public static boolean wordBreak(String s, List<String> wordDict) {
        Set<String> dict = new HashSet<>(wordDict);
        boolean[] dp = new boolean[s.length() + 1];
        dp[0] = true;
        for (int i = 1; i <= s.length(); i++) {
            for (int j = 0; j < i; j++) {
                if (dp[j] && dict.contains(s.substring(j, i))) {
                    dp[i] = true;
                    break;
                }
            }
        }
        return dp[s.length()];
    }
}`,
        timeComplexity: "O(N^2) Word Break; O(N^3) Interval DP",
        spaceComplexity: "O(N) or O(N^2)",
        commonMistakes: ["In Interval DP, looping `left` from `0..n` in the outer loop before smaller sub-intervals `dp[k][right]` have been computed."],
        variations: ["Word Break", "Burst Balloons", "Minimum Cost to Cut a Stick"],
        problems: [
          ["Word Break", "Medium", "word-break"],
          ["Burst Balloons", "Hard", "burst-balloons"],
          ["Minimum Cost to Cut a Stick", "Hard", "minimum-cost-to-cut-a-stick"],
        ],
      }),
      buildPatternTopic({
        num: 45,
        chapterNum: 7,
        name: "State Machine DP",
        difficulty: "Medium–Hard",
        whenToRecognize:
          "Best Time to Buy and Sell Stock with Cooldown, Transaction Fee, or At Most K Transactions.",
        intuition:
          "Model explicit states at day `i` (`held`, `sold`, `rest`) and write the exact transitions between states.",
        steps: [
          "Initialize `held = -prices[0]`, `sold = 0`, `rest = 0`.",
          "Each day: `nextHeld = max(held, rest - price)`, `nextSold = held + price`, `nextRest = max(rest, sold)`.",
        ],
        pseudocode: `held = -P[0], sold = 0, rest = 0
for p in P[1..]:
  prevSold = sold
  sold = held + p
  held = max(held, rest - p)
  rest = max(rest, prevSold)`,
        javaCode: `public class Pattern45StateMachineDP {
    public static int maxProfitWithCooldown(int[] prices) {
        int held = -prices[0], sold = 0, rest = 0;
        for (int i = 1; i < prices.length; i++) {
            int prevSold = sold;
            sold = held + prices[i];
            held = Math.max(held, rest - prices[i]);
            rest = Math.max(rest, prevSold);
        }
        return Math.max(sold, rest);
    }
}`,
        timeComplexity: "O(N)",
        spaceComplexity: "O(1)",
        commonMistakes: ["Updating `held` using the newly updated `rest` from the same day instead of the previous day's `rest`."],
        variations: ["Stock with Cooldown", "Stock with Transaction Fee", "Stock III & IV (At Most K Transactions)"],
        problems: [
          ["Best Time to Buy and Sell Stock with Cooldown", "Medium", "best-time-to-buy-and-sell-stock-with-cooldown"],
          ["Best Time to Buy and Sell Stock with Transaction Fee", "Medium", "best-time-to-buy-and-sell-stock-with-transaction-fee"],
          ["Best Time to Buy and Sell Stock III", "Hard", "best-time-to-buy-and-sell-stock-iii"],
        ],
      }),
    ],
  },
  {
    chapterId: "pat-ch-8",
    number: 8,
    title: "Chapter 8 — Other Important Patterns (Patterns 46–50)",
    estimatedMinutes: 50,
    summary:
      "Patterns 46–50: Bit Manipulation, Meet in the Middle, Matrix Traversal & In-Place Rotation, Reservoir Sampling, and Rolling Hash / KMP String Matching.",
    revisionSummary: [
      "Patterns 46–50 complete the 50-pattern library with bitwise algebra, O(2^(n/2)) split-search, in-place matrix geometry, streaming probability, and linear-time string matching.",
    ],
    topics: [
      buildPatternTopic({
        num: 46,
        chapterNum: 8,
        name: "Bit Manipulation",
        difficulty: "Easy–Medium",
        whenToRecognize:
          "Single Number (`a ^ a == 0`), Single Number III (two unique numbers), Counting Bits, or Bitmask DP.",
        intuition:
          "XOR is commutative, associative, self-inverse (`x ^ x = 0`), and `diff & -diff` isolates the rightmost bit where two unique numbers differ.",
        steps: [
          "XOR all numbers to get `xor = a ^ b`.",
          "Find lowest set bit `lowBit = xor & -xor`.",
          "Partition numbers into two groups based on `(num & lowBit) == 0` to isolate `a` and `b`.",
        ],
        pseudocode: `xor = 0; for x in A: xor ^= x
mask = xor & -xor
for x in A: if (x & mask) == 0: a ^= x else: b ^= x`,
        javaCode: `public class Pattern46BitManipulation {
    public static int[] singleNumberIII(int[] nums) {
        int xor = 0;
        for (int x : nums) xor ^= x;
        int lowBit = xor & -xor;
        int a = 0, b = 0;
        for (int x : nums) {
            if ((x & lowBit) == 0) a ^= x;
            else b ^= x;
        }
        return new int[]{a, b};
    }
}`,
        timeComplexity: "O(N)",
        spaceComplexity: "O(1)",
        commonMistakes: ["Writing `x & mask == 0` without parentheses around `(x & mask)` (in Java `==` has higher precedence than `&`!)."],
        variations: ["Single Number I, II, III", "Counting Bits `dp[i] = dp[i >> 1] + (i & 1)`", "Bitmask Subset Enumeration"],
        problems: [
          ["Single Number", "Easy", "single-number"],
          ["Single Number III", "Medium", "single-number-iii"],
          ["Counting Bits", "Easy", "counting-bits"],
        ],
      }),
      buildPatternTopic({
        num: 47,
        chapterNum: 8,
        name: "Meet in the Middle",
        difficulty: "Hard",
        whenToRecognize:
          "Subset sum or partition problems where `N <= 40` (too large for O(2^40) brute force, and values are too large for O(N * Sum) Knapsack DP).",
        intuition:
          "Split the `N = 40` array into two halves of size `20`, generate all `2^20 = 1,048,576` subset sums for each half, sort the right half, and binary search complements!",
        steps: [
          "Generate all subset sums of `nums[0..n/2 - 1]` and `nums[n/2..n - 1]`.",
          "Sort the second list and use binary search / two pointers to match `target - leftSum`.",
        ],
        pseudocode: `leftSums = allSubsetSums(A[0..n/2])
rightSums = sort(allSubsetSums(A[n/2..n]))
for s in leftSums: binarySearch(rightSums, goal - s)`,
        javaCode: `import java.util.*;

public class Pattern47MeetInTheMiddle {
    public static int minAbsDifference(int[] nums, int goal) {
        int n = nums.length;
        int[] left = buildSums(Arrays.copyOfRange(nums, 0, n / 2));
        int[] right = buildSums(Arrays.copyOfRange(nums, n / 2, n));
        Arrays.sort(right);
        int ans = Math.abs(goal);
        for (int lSum : left) {
            int target = goal - lSum;
            int idx = Arrays.binarySearch(right, target);
            if (idx >= 0) return 0;
            int ins = -(idx + 1);
            if (ins < right.length) ans = Math.min(ans, Math.abs(target - right[ins]));
            if (ins > 0) ans = Math.min(ans, Math.abs(target - right[ins - 1]));
        }
        return ans;
    }

    private static int[] buildSums(int[] arr) {
        int[] sums = new int[1 << arr.length];
        for (int i = 0; i < arr.length; i++) {
            int step = 1 << i;
            for (int mask = 0; mask < step; mask++) sums[mask | step] = sums[mask] + arr[i];
        }
        return sums;
    }
}`,
        timeComplexity: "O(2^(N/2) * (N/2))",
        spaceComplexity: "O(2^(N/2))",
        commonMistakes: ["Trying standard O(2^N) backtracking when N = 36..40."],
        variations: ["Closest Subsequence Sum", "Partition Array Into Two Arrays to Minimize Sum Difference"],
        problems: [
          ["Closest Subsequence Sum", "Hard", "closest-subsequence-sum"],
          ["Partition Array Into Two Arrays to Minimize Sum Difference", "Hard", "partition-array-into-two-arrays-to-minimize-sum-difference"],
          ["Split Array With Same Average", "Hard", "split-array-with-same-average"],
        ],
      }),
      buildPatternTopic({
        num: 48,
        chapterNum: 8,
        name: "Matrix Traversal & In-Place Geometry",
        difficulty: "Medium",
        whenToRecognize:
          "Spiral Matrix, Rotate Image 90 degrees in-place, or Set Matrix Zeroes in O(1) space.",
        intuition:
          "Rotating an `N x N` matrix 90° clockwise in-place is simply Transpose (`swap(m[r][c], m[c][r])`) followed by reversing each row!",
        steps: [
          "For 90° clockwise rotation: Transpose across main diagonal (`c = r + 1..n - 1`), then reverse each row.",
          "For Spiral Matrix: maintain 4 shrinking boundaries `top, bottom, left, right`.",
        ],
        pseudocode: `// Rotate 90 deg clockwise:
for r in 0..n-1: for c in r+1..n-1: swap(M[r][c], M[c][r])
for row in M: reverse(row)`,
        javaCode: `public class Pattern48MatrixGeometry {
    public static void rotate(int[][] matrix) {
        int n = matrix.length;
        for (int r = 0; r < n; r++) {
            for (int c = r + 1; c < n; c++) {
                int tmp = matrix[r][c];
                matrix[r][c] = matrix[c][r];
                matrix[c][r] = tmp;
            }
        }
        for (int r = 0; r < n; r++) {
            for (int l = 0, hi = n - 1; l < hi; l++, hi--) {
                int tmp = matrix[r][l];
                matrix[r][l] = matrix[r][hi];
                matrix[r][hi] = tmp;
            }
        }
    }
}`,
        timeComplexity: "O(M * N)",
        spaceComplexity: "O(1) in-place",
        commonMistakes: ["Looping `c` from `0..n-1` instead of `r+1..n-1` during Transpose, which swaps elements twice and leaves the matrix unchanged!"],
        variations: ["Rotate Image", "Spiral Matrix", "Set Matrix Zeroes (First Row/Col Markers)"],
        problems: [
          ["Rotate Image", "Medium", "rotate-image"],
          ["Spiral Matrix", "Medium", "spiral-matrix"],
          ["Set Matrix Zeroes", "Medium", "set-matrix-zeroes"],
        ],
      }),
      buildPatternTopic({
        num: 49,
        chapterNum: 8,
        name: "Reservoir Sampling",
        difficulty: "Medium",
        whenToRecognize:
          "Selecting 1 or K random items with uniform probability `1/N` from an unknown-length stream or linked list in a single pass and O(1) space.",
        intuition:
          "When the `i`-th element (1-indexed) arrives, replace the chosen element with probability `1/i`. By telescoping product `(1/i) * (i/(i+1)) * ... * ((n-1)/n) = 1/n`, every element has exact probability `1/n`.",
        steps: [
          "Initialize `chosen = head.val` and `count = 1`.",
          "For each subsequent item, increment `count++` and if `rand.nextInt(count) == 0`, set `chosen = curr.val`.",
        ],
        pseudocode: `count = 0
for x in stream:
  count++
  if randomInt(0, count - 1) == 0:
    chosen = x`,
        javaCode: `import java.util.concurrent.ThreadLocalRandom;

public class Pattern49ReservoirSampling {
    public static class ListNode { int val; ListNode next; }
    private final ListNode head;

    public Pattern49ReservoirSampling(ListNode head) { this.head = head; }

    public int getRandom() {
        int chosen = head.val, i = 1;
        for (ListNode cur = head.next; cur != null; cur = cur.next) {
            i++;
            if (ThreadLocalRandom.current().nextInt(i) == 0) {
                chosen = cur.val;
            }
        }
        return chosen;
    }
}`,
        timeComplexity: "O(N) stream pass",
        spaceComplexity: "O(1)",
        commonMistakes: ["Generating `nextInt(i + 1)` with off-by-one indexing, skewing the first element's probability."],
        variations: ["Single-Item Reservoir Sampling", "Size-K Reservoir Sampling", "Random Pick Index"],
        problems: [
          ["Linked List Random Node", "Medium", "linked-list-random-node"],
          ["Random Pick Index", "Medium", "random-pick-index"],
          ["Random Pick with Weight", "Medium", "random-pick-with-weight"],
        ],
      }),
      buildPatternTopic({
        num: 50,
        chapterNum: 8,
        name: "String Rolling Hash & KMP Pattern Matching",
        difficulty: "Hard",
        whenToRecognize:
          "Linear-time O(N + M) substring search, Longest Duplicate Substring (Rabin-Karp + Binary Search), or Shortest Palindrome (KMP LPS array).",
        intuition:
          "KMP precomputes the Longest Proper Prefix which is also a Suffix (`lps` table) so mismatching after `j` matched characters jumps directly to `lps[j - 1]` without ever backing up the text pointer `i`.",
        steps: [
          "Build `lps` array of length `M` for `pattern` in O(M).",
          "Scan `text` with `i` and `pattern` with `j`: on mismatch fall back `j = lps[j - 1]`.",
        ],
        pseudocode: `buildLPS(P):
  for i in 1..m-1:
    while len > 0 and P[i] != P[len]: len = lps[len - 1]
    if P[i] == P[len]: lps[i] = ++len`,
        javaCode: `public class Pattern50KmpAndRollingHash {
    public static int strStr(String haystack, String needle) {
        if (needle.isEmpty()) return 0;
        int[] lps = buildLps(needle);
        for (int i = 0, j = 0; i < haystack.length(); ) {
            if (haystack.charAt(i) == needle.charAt(j)) {
                i++; j++;
                if (j == needle.length()) return i - j;
            } else if (j > 0) {
                j = lps[j - 1];
            } else {
                i++;
            }
        }
        return -1;
    }

    private static int[] buildLps(String p) {
        int[] lps = new int[p.length()];
        for (int i = 1, len = 0; i < p.length(); ) {
            if (p.charAt(i) == p.charAt(len)) lps[i++] = ++len;
            else if (len > 0) len = lps[len - 1];
            else lps[i++] = 0;
        }
        return lps;
    }
}`,
        timeComplexity: "O(N + M)",
        spaceComplexity: "O(M) LPS table",
        commonMistakes: ["Incrementing `i` on a mismatch when `j > 0` instead of keeping `i` fixed and falling back `j = lps[j - 1]`."],
        variations: ["KMP Substring Search", "Shortest Palindrome (`s + '#' + rev(s)` LPS)", "Rabin-Karp Rolling Hash"],
        problems: [
          ["Find the Index of the First Occurrence in a String", "Easy", "find-the-index-of-the-first-occurrence-in-a-string"],
          ["Shortest Palindrome", "Hard", "shortest-palindrome"],
          ["Longest Duplicate Substring", "Hard", "longest-duplicate-substring"],
        ],
      }),
    ],
  },
];
