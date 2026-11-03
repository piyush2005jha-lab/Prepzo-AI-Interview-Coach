/**
 * TOP 50 INTERVIEW PATTERNS — PART 1 (Patterns 1–27, Chapters 1–4)
 * Categories:
 * 1. Arrays and Strings (Patterns 1–10)
 * 2. Hashing and Stack (Patterns 11–15)
 * 3. Linked Lists (Patterns 16–18)
 * 4. Trees and Graphs (Patterns 19–27)
 */

function buildPatternTopic({
  num,
  chapterNum,
  name,
  difficulty,
  whenToRecognize,
  intuition,
  steps,
  pseudocode,
  javaCode,
  timeComplexity,
  spaceComplexity,
  commonMistakes,
  variations,
  problems,
}) {
  return {
    topicId: `pat-${num}`,
    patternNumber: num,
    title: `Pattern #${num}: ${name}`,
    difficulty,
    whenToRecognize,
    definition: `When to Recognize: ${whenToRecognize} | Difficulty: ${difficulty}`,
    intuition,
    explanation: `Step-by-Step Approach:\n${steps
      .map((s, i) => `${i + 1}. ${s}`)
      .join("\n")}\n\nPseudocode:\n${pseudocode}\n\nCommon Interview Variations:\n${variations.join(
      " · "
    )}`,
    pseudocode,
    codeLanguage: "java",
    codeExample: javaCode,
    timeComplexity,
    spaceComplexity,
    commonMistakes,
    interviewVariations: variations,
    interviewQuestions: [
      {
        question: `How do you recognize when to apply Pattern #${num} (${name}) in an interview, and what are its common variations?`,
        answer: `Recognize it when: ${whenToRecognize} Core intuition: ${intuition} Common variations include: ${variations.join(
          ", "
        )}.`,
      },
    ],
    practiceProblems: problems.map(([title, diff, slug]) => ({
      title,
      difficulty: diff,
      url: `https://leetcode.com/problems/${slug}/`,
      platform: "LeetCode",
    })),
  };
}

export const patternsChaptersPart1 = [
  {
    chapterId: "pat-ch-1",
    number: 1,
    title: "Chapter 1 — Arrays and Strings (Patterns 1–10)",
    estimatedMinutes: 75,
    summary:
      "Patterns 1–10: Two Pointers, Sliding Window, Prefix Sum, Difference Array, Kadane's Algorithm, Binary Search, Sorting & Greedy, Cyclic Sort, Merge Intervals, and Sweep Line.",
    revisionSummary: [
      "Patterns 1–10 reduce O(n^2) contiguous or coordinate-range problems to O(n) or O(n log n) using monotonic pointers, prefix/difference accumulators, or interval sorting.",
    ],
    topics: [
      buildPatternTopic({
        num: 1,
        chapterNum: 1,
        name: "Two Pointers",
        difficulty: "Easy–Medium",
        whenToRecognize:
          "Sorted array pair/triplet sums, palindrome verification, in-place deduplication, or container width/height maximization.",
        intuition:
          "By starting pointers at opposite ends (`left = 0, right = n - 1`) of a sorted array, comparing `nums[left] + nums[right]` to `target` eliminates an entire row or column of the pair matrix in O(1) time.",
        steps: [
          "Sort the array if order is not required by indices, or use existing sorted order.",
          "Initialize `left = 0` and `right = n - 1`.",
          "While `left < right`, evaluate current pair and move `left++` (to increase sum) or `right--` (to decrease sum).",
        ],
        pseudocode: `left = 0, right = n - 1
while left < right:
  sum = A[left] + A[right]
  if sum == target: return [left, right]
  else if sum < target: left++
  else: right--`,
        javaCode: `public class Pattern01TwoPointers {
    public static int[] twoSumSorted(int[] numbers, int target) {
        int left = 0, right = numbers.length - 1;
        while (left < right) {
            int sum = numbers[left] + numbers[right];
            if (sum == target) return new int[]{left + 1, right + 1};
            if (sum < target) left++;
            else right--;
        }
        return new int[]{-1, -1};
    }
}`,
        timeComplexity: "O(n) on sorted input; O(n^2) for 3Sum",
        spaceComplexity: "O(1) auxiliary space",
        commonMistakes: [
          "Not skipping duplicate values in 3Sum (`while (left < right && nums[left] == nums[left - 1]) left++`).",
        ],
        variations: ["Opposite-Ends 2Sum/3Sum", "Fast/Slow Read-Write Deduplication", "Trapping Rain Water Two Pointers"],
        problems: [
          ["Two Sum II - Input Array Is Sorted", "Medium", "two-sum-ii-input-array-is-sorted"],
          ["3Sum", "Medium", "3sum"],
          ["Container With Most Water", "Medium", "container-with-most-water"],
        ],
      }),
      buildPatternTopic({
        num: 2,
        chapterNum: 1,
        name: "Sliding Window",
        difficulty: "Medium",
        whenToRecognize:
          "Longest, shortest, or count of contiguous subarrays/substrings satisfying a monotonic constraint (at most K distinct, sum >= target with positive numbers).",
        intuition:
          "Maintain a dynamic window `[left, right]` that expands `right` each step and advances `left` only when the window invariant is violated.",
        steps: [
          "Initialize `left = 0` and window aggregate state (sum, frequency map, violation counter).",
          "Iterate `right` from `0` to `n - 1` and incorporate `nums[right]`.",
          "While the window violates the constraint, remove `nums[left]` and increment `left++`, updating the best length.",
        ],
        pseudocode: `left = 0
for right in 0..n-1:
  add(A[right])
  while invalid(window):
    remove(A[left++])
  ans = max(ans, right - left + 1)`,
        javaCode: `public class Pattern02SlidingWindow {
    public static int minSubArrayLen(int target, int[] nums) {
        int left = 0, sum = 0, minLen = Integer.MAX_VALUE;
        for (int right = 0; right < nums.length; right++) {
            sum += nums[right];
            while (sum >= target) {
                minLen = Math.min(minLen, right - left + 1);
                sum -= nums[left++];
            }
        }
        return minLen == Integer.MAX_VALUE ? 0 : minLen;
    }
}`,
        timeComplexity: "O(n) — each element enters and leaves the window once",
        spaceComplexity: "O(1) or O(alphabet size)",
        commonMistakes: [
          "Using sliding window on arrays with negative numbers for target sum problems.",
        ],
        variations: ["Fixed-Size Window", "Variable-Size Longest Window", "Exactly-K = AtMost(K) - AtMost(K-1)"],
        problems: [
          ["Minimum Size Subarray Sum", "Medium", "minimum-size-subarray-sum"],
          ["Longest Substring Without Repeating Characters", "Medium", "longest-substring-without-repeating-characters"],
          ["Minimum Window Substring", "Hard", "minimum-window-substring"],
        ],
      }),
      buildPatternTopic({
        num: 3,
        chapterNum: 1,
        name: "Prefix Sum",
        difficulty: "Easy–Medium",
        whenToRecognize:
          "Repeated range sum queries `[L, R]`, 2D submatrix sum queries, or pivot equilibrium index.",
        intuition:
          "Precomputing `P[i + 1] = P[i] + A[i]` allows any contiguous subarray sum `A[L..R]` to be answered in O(1) via subtraction `P[R + 1] - P[L]`.",
        steps: [
          "Allocate `prefix` of length `n + 1` with `prefix[0] = 0`.",
          "Fill `prefix[i + 1] = prefix[i] + nums[i]`.",
          "Answer range `[L, R]` as `prefix[R + 1] - prefix[L]`.",
        ],
        pseudocode: `P[0] = 0
for i in 0..n-1: P[i+1] = P[i] + A[i]
query(L, R) = P[R+1] - P[L]`,
        javaCode: `public class Pattern03PrefixSum {
    private final int[] prefix;
    public Pattern03PrefixSum(int[] nums) {
        prefix = new int[nums.length + 1];
        for (int i = 0; i < nums.length; i++) prefix[i + 1] = prefix[i] + nums[i];
    }
    public int sumRange(int left, int right) {
        return prefix[right + 1] - prefix[left];
    }
}`,
        timeComplexity: "O(n) build, O(1) per query",
        spaceComplexity: "O(n) prefix array",
        commonMistakes: ["Off-by-one indexing when omitting the leading zero at `prefix[0]`."],
        variations: ["1D Prefix Sum", "2D Inclusion-Exclusion Matrix Prefix Sum", "Prefix XOR"],
        problems: [
          ["Range Sum Query - Immutable", "Easy", "range-sum-query-immutable"],
          ["Range Sum Query 2D - Immutable", "Medium", "range-sum-query-2d-immutable"],
          ["Find Pivot Index", "Easy", "find-pivot-index"],
        ],
      }),
      buildPatternTopic({
        num: 4,
        chapterNum: 1,
        name: "Difference Array",
        difficulty: "Medium",
        whenToRecognize:
          "Applying many offline range increment updates `[L, R] += val` followed by reading the final array.",
        intuition:
          "Instead of looping `L..R` per update in O(n), add `+val` at `diff[L]` and `-val` at `diff[R + 1]` in O(1), then take a single prefix sum at the end.",
        steps: [
          "Create `diff` array of size `n + 1` initialized to 0.",
          "For each update `[L, R, val]`, do `diff[L] += val` and `if (R + 1 < n) diff[R + 1] -= val`.",
          "Compute the running prefix sum of `diff` to reconstruct the final values.",
        ],
        pseudocode: `for [L, R, v] in updates:
  diff[L] += v
  diff[R + 1] -= v
return prefixSum(diff)`,
        javaCode: `public class Pattern04DifferenceArray {
    public static int[] corpFlightBookings(int[][] bookings, int n) {
        int[] diff = new int[n + 1];
        for (int[] b : bookings) {
            diff[b[0] - 1] += b[2];
            diff[b[1]] -= b[2];
        }
        int[] res = new int[n];
        int running = 0;
        for (int i = 0; i < n; i++) {
            running += diff[i];
            res[i] = running;
        }
        return res;
    }
}`,
        timeComplexity: "O(1) per range update, O(n) final reconstruction",
        spaceComplexity: "O(n) difference array",
        commonMistakes: ["Forgetting 1-based vs 0-based index conversion on booking endpoints."],
        variations: ["1D Range Addition", "Car Pooling Capacity Check", "Shifting Letters II"],
        problems: [
          ["Corporate Flight Bookings", "Medium", "corporate-flight-bookings"],
          ["Car Pooling", "Medium", "car-pooling"],
          ["Shifting Letters II", "Medium", "shifting-letters-ii"],
        ],
      }),
      buildPatternTopic({
        num: 5,
        chapterNum: 1,
        name: "Kadane's Algorithm",
        difficulty: "Medium",
        whenToRecognize:
          "Maximum contiguous subarray sum, maximum circular subarray sum, or maximum subarray product.",
        intuition:
          "At index `i`, a negative running prefix sum can only hurt future subarrays, so we reset `curr = Math.max(nums[i], curr + nums[i])`.",
        steps: [
          "Initialize `curr = nums[0]` and `best = nums[0]`.",
          "For `i = 1..n-1`, update `curr = Math.max(nums[i], curr + nums[i])` and `best = Math.max(best, curr)`.",
          "For Maximum Product Subarray, track both `maxProd` and `minProd` because a negative times a negative becomes positive.",
        ],
        pseudocode: `curr = best = A[0]
for x in A[1..n-1]:
  curr = max(x, curr + x)
  best = max(best, curr)`,
        javaCode: `public class Pattern05Kadane {
    public static int maxSubArray(int[] nums) {
        int curr = nums[0], best = nums[0];
        for (int i = 1; i < nums.length; i++) {
            curr = Math.max(nums[i], curr + nums[i]);
            best = Math.max(best, curr);
        }
        return best;
    }
}`,
        timeComplexity: "O(n)",
        spaceComplexity: "O(1)",
        commonMistakes: ["Initializing `best = 0` when all array elements are negative."],
        variations: ["Standard Max Subarray", "Max Circular Subarray (Total - MinSubarray)", "Max Product Subarray"],
        problems: [
          ["Maximum Subarray", "Medium", "maximum-subarray"],
          ["Maximum Sum Circular Subarray", "Medium", "maximum-sum-circular-subarray"],
          ["Maximum Product Subarray", "Medium", "maximum-product-subarray"],
        ],
      }),
      buildPatternTopic({
        num: 6,
        chapterNum: 1,
        name: "Binary Search (Index & Answer Space)",
        difficulty: "Medium",
        whenToRecognize:
          "Searching in sorted/rotated arrays, or minimizing/maximizing a threshold `X` where `canAchieve(X)` is monotonic (`FFF...TTT`).",
        intuition:
          "Whenever a feasibility predicate `feasible(mid)` transitions monotonically from `false` to `true`, binary search finds the exact boundary in O(log(range)) evaluations.",
        steps: [
          "Identify the search bounds `[lo, hi]` (indices or min/max possible answer).",
          "Compute `mid = lo + (hi - lo) / 2`.",
          "If `feasible(mid)` is true, narrow to `[lo, mid]` (`hi = mid`); otherwise `lo = mid + 1`.",
        ],
        pseudocode: `while lo < hi:
  mid = lo + (hi - lo) / 2
  if feasible(mid): hi = mid
  else: lo = mid + 1
return lo`,
        javaCode: `public class Pattern06BinarySearch {
    public static int minEatingSpeed(int[] piles, int h) {
        int lo = 1, hi = 1_000_000_000;
        while (lo < hi) {
            int mid = lo + (hi - lo) / 2;
            long hours = 0;
            for (int p : piles) hours += (p + mid - 1) / mid;
            if (hours <= h) hi = mid;
            else lo = mid + 1;
        }
        return lo;
    }
}`,
        timeComplexity: "O(n log(maxVal)) for Binary Search on Answer",
        spaceComplexity: "O(1)",
        commonMistakes: ["Integer overflow when summing `hours` without `long`."],
        variations: ["Lower/Upper Bound", "Rotated Sorted Array", "Binary Search on Answer Space"],
        problems: [
          ["Koko Eating Bananas", "Medium", "koko-eating-bananas"],
          ["Search in Rotated Sorted Array", "Medium", "search-in-rotated-sorted-array"],
          ["Capacity To Ship Packages Within D Days", "Medium", "capacity-to-ship-packages-within-d-days"],
        ],
      }),
      buildPatternTopic({
        num: 7,
        chapterNum: 1,
        name: "Sorting and Greedy",
        difficulty: "Medium",
        whenToRecognize:
          "Pairing smallest with smallest/largest, minimizing waiting time, or custom comparator ordering (e.g., Largest Number).",
        intuition:
          "Sorting reveals structure so local greedy pairings become provably optimal via exchange arguments.",
        steps: [
          "Sort the input using natural order or a custom comparator `(a, b) -> ...`.",
          "Sweep linearly and commit the greedy choice.",
        ],
        pseudocode: `sort(items, comparator)
for item in items:
  applyGreedyChoice(item)`,
        javaCode: `import java.util.*;

public class Pattern07SortingGreedy {
    public static int findContentChildren(int[] g, int[] s) {
        Arrays.sort(g);
        Arrays.sort(s);
        int child = 0, cookie = 0;
        while (child < g.length && cookie < s.length) {
            if (s[cookie] >= g[child]) child++;
            cookie++;
        }
        return child;
    }
}`,
        timeComplexity: "O(n log n)",
        spaceComplexity: "O(1) or O(log n) sort stack",
        commonMistakes: ["Writing a non-transitive comparator that throws `IllegalArgumentException` in Java TimSort."],
        variations: ["Two-Array Greedy Match", "Custom String Concatenation Comparator `(b+a).compareTo(a+b)`"],
        problems: [
          ["Assign Cookies", "Easy", "assign-cookies"],
          ["Largest Number", "Medium", "largest-number"],
          ["Boats to Save People", "Medium", "boats-to-save-people"],
        ],
      }),
      buildPatternTopic({
        num: 8,
        chapterNum: 1,
        name: "Cyclic Sort",
        difficulty: "Medium–Hard",
        whenToRecognize:
          "Finding missing or duplicate numbers in an array of length `n` containing values in the range `[1, n]` using O(n) time and O(1) extra space.",
        intuition:
          "Each value `x` in `[1, n]` belongs at index `x - 1`. Swapping elements into their home index places every valid number at `nums[i] == i + 1`.",
        steps: [
          "Loop `i = 0..n-1`: while `nums[i] in [1..n]` and `nums[nums[i] - 1] != nums[i]`, swap `nums[i]` with `nums[nums[i] - 1]`.",
          "Scan `0..n-1`: the first index where `nums[i] != i + 1` reveals the missing value `i + 1`.",
        ],
        pseudocode: `for i in 0..n-1:
  while 1 <= A[i] <= n and A[A[i]-1] != A[i]:
    swap(A[i], A[A[i]-1])`,
        javaCode: `public class Pattern08CyclicSort {
    public static int firstMissingPositive(int[] nums) {
        int n = nums.length;
        for (int i = 0; i < n; i++) {
            while (nums[i] >= 1 && nums[i] <= n && nums[nums[i] - 1] != nums[i]) {
                int targetIdx = nums[i] - 1;
                int tmp = nums[i];
                nums[i] = nums[targetIdx];
                nums[targetIdx] = tmp;
            }
        }
        for (int i = 0; i < n; i++) {
            if (nums[i] != i + 1) return i + 1;
        }
        return n + 1;
    }
}`,
        timeComplexity: "O(n) — each swap places at least one number into its final index",
        spaceComplexity: "O(1) in-place",
        commonMistakes: ["Checking `nums[i] != i + 1` instead of `nums[nums[i] - 1] != nums[i]`, causing an infinite swap loop when duplicates exist."],
        variations: ["First Missing Positive", "Find All Duplicates in Array", "Set Mismatch"],
        problems: [
          ["First Missing Positive", "Hard", "first-missing-positive"],
          ["Find All Numbers Disappeared in an Array", "Easy", "find-all-numbers-disappeared-in-an-array"],
          ["Find All Duplicates in an Array", "Medium", "find-all-duplicates-in-an-array"],
        ],
      }),
      buildPatternTopic({
        num: 9,
        chapterNum: 1,
        name: "Merge Intervals",
        difficulty: "Medium",
        whenToRecognize:
          "Coalescing overlapping time intervals, inserting a new interval, or finding free calendar slots.",
        intuition:
          "Once intervals are sorted by `start` time, overlapping intervals are guaranteed to be adjacent in the sorted list (`next.start <= current.end`).",
        steps: [
          "Sort intervals by `a[0]` ascending.",
          "Push the first interval to `merged`.",
          "For each interval, if `curr[0] <= last[1]`, extend `last[1] = Math.max(last[1], curr[1])`; else append `curr`.",
        ],
        pseudocode: `sort(intervals by start)
for iv in intervals:
  if iv.start <= prev.end: prev.end = max(prev.end, iv.end)
  else: merged.add(iv)`,
        javaCode: `import java.util.*;

public class Pattern09MergeIntervals {
    public static int[][] merge(int[][] intervals) {
        Arrays.sort(intervals, Comparator.comparingInt(a -> a[0]));
        List<int[]> merged = new ArrayList<>();
        for (int[] iv : intervals) {
            if (merged.isEmpty() || merged.get(merged.size() - 1)[1] < iv[0]) {
                merged.add(iv);
            } else {
                merged.get(merged.size() - 1)[1] = Math.max(merged.get(merged.size() - 1)[1], iv[1]);
            }
        }
        return merged.toArray(new int[0][]);
    }
}`,
        timeComplexity: "O(n log n)",
        spaceComplexity: "O(n) output list",
        commonMistakes: ["Setting `last[1] = iv[1]` instead of `Math.max(last[1], iv[1])` when `last` completely encloses `iv`."],
        variations: ["Merge Overlapping Intervals", "Insert Interval", "Interval List Intersections"],
        problems: [
          ["Merge Intervals", "Medium", "merge-intervals"],
          ["Insert Interval", "Medium", "insert-interval"],
          ["Interval List Intersections", "Medium", "interval-list-intersections"],
        ],
      }),
      buildPatternTopic({
        num: 10,
        chapterNum: 1,
        name: "Sweep Line",
        difficulty: "Medium–Hard",
        whenToRecognize:
          "Counting maximum concurrent meetings/rooms, skyline contour, or point-in-interval overlap counts.",
        intuition:
          "Convert each interval `[start, end]` into two events `(start, +1)` and `(end, -1)`, sort events by coordinate, and sweep a running counter across the timeline.",
        steps: [
          "Create events `(start, +1)` and `(end, -1)` for every interval.",
          "Sort events by time ascending; on ties, process `-1` (end) before `+1` (start) if touching endpoints do not overlap.",
          "Track `active += delta` and `maxActive = Math.max(maxActive, active)`.",
        ],
        pseudocode: `events = [(s, +1), (e, -1) for [s, e] in intervals]
sort(events)
for (t, delta) in events:
  active += delta; best = max(best, active)`,
        javaCode: `import java.util.*;

public class Pattern10SweepLine {
    public static int minMeetingRooms(int[][] intervals) {
        int[][] events = new int[intervals.length * 2][2];
        int k = 0;
        for (int[] iv : intervals) {
            events[k++] = new int[]{iv[0], 1};
            events[k++] = new int[]{iv[1], -1};
        }
        Arrays.sort(events, (a, b) -> a[0] != b[0] ? Integer.compare(a[0], b[0]) : Integer.compare(a[1], b[1]));
        int active = 0, maxRooms = 0;
        for (int[] ev : events) {
            active += ev[1];
            maxRooms = Math.max(maxRooms, active);
        }
        return maxRooms;
    }
}`,
        timeComplexity: "O(n log n)",
        spaceComplexity: "O(n) events",
        commonMistakes: ["Wrong tie-breaking at identical timestamps (`[1, 5]` and `[5, 8]`: end `-1` must come before start `+1`)."],
        variations: ["Meeting Rooms II", "My Calendar III", "The Skyline Problem"],
        problems: [
          ["My Calendar III", "Hard", "my-calendar-iii"],
          ["The Skyline Problem", "Hard", "the-skyline-problem"],
          ["Number of Flowers in Full Bloom", "Hard", "number-of-flowers-in-full-bloom"],
        ],
      }),
    ],
  },
  {
    chapterId: "pat-ch-2",
    number: 2,
    title: "Chapter 2 — Hashing and Stack (Patterns 11–15)",
    estimatedMinutes: 45,
    summary:
      "Patterns 11–15: HashMap Frequency & Prefix Lookup, Monotonic Stack, Monotonic Queue, Next Greater Element, and Prefix/Suffix Products.",
    revisionSummary: [
      "Patterns 11–15 combine O(1) hash lookups, monotonic stack/deque invariants, and division-free prefix/suffix sweeps.",
    ],
    topics: [
      buildPatternTopic({
        num: 11,
        chapterNum: 2,
        name: "HashMap Frequency",
        difficulty: "Easy–Medium",
        whenToRecognize:
          "Anagram grouping, Longest Consecutive Sequence O(n), or Subarray Sum Equals K / Divisible by K.",
        intuition:
          "Counting element frequencies or prefix remainders in a HashMap trades O(n) space for O(1) complement lookups.",
        steps: [
          "Populate a `HashMap<Key, Integer>` of counts or earliest indices.",
          "Query complements or sequence starts (`!set.contains(num - 1)`) in O(1).",
        ],
        pseudocode: `map = {0: 1}
for x in A:
  sum += x
  ans += map.getOrDefault(sum - k, 0)
  map[sum]++`,
        javaCode: `import java.util.*;

public class Pattern11HashMapFrequency {
    public static int longestConsecutive(int[] nums) {
        Set<Integer> set = new HashSet<>();
        for (int x : nums) set.add(x);
        int best = 0;
        for (int x : set) {
            if (!set.contains(x - 1)) {
                int curr = x, len = 1;
                while (set.contains(curr + 1)) { curr++; len++; }
                best = Math.max(best, len);
            }
        }
        return best;
    }
}`,
        timeComplexity: "O(n) average",
        spaceComplexity: "O(n)",
        commonMistakes: ["Iterating over `nums` (which may have duplicates) instead of `set` in Longest Consecutive Sequence."],
        variations: ["Frequency Bucket Sort", "Prefix Sum Modulo K", "Longest Consecutive Sequence"],
        problems: [
          ["Longest Consecutive Sequence", "Medium", "longest-consecutive-sequence"],
          ["Subarray Sum Equals K", "Medium", "subarray-sum-equals-k"],
          ["Subarray Sums Divisible by K", "Medium", "subarray-sums-divisible-by-k"],
        ],
      }),
      buildPatternTopic({
        num: 12,
        chapterNum: 2,
        name: "Monotonic Stack",
        difficulty: "Medium–Hard",
        whenToRecognize:
          "Largest Rectangle in Histogram, Trapping Rain Water, Sum of Subarray Minimums, or Remove K Digits.",
        intuition:
          "Maintain indices in increasing order of height so when a shorter bar arrives, the popped bar's left and right boundaries are known immediately.",
        steps: [
          "Maintain an `ArrayDeque<Integer>` of indices with monotonic values.",
          "When `heights[i] < heights[stack.peek()]`, pop `mid = stack.pop()`; its left boundary is `stack.peek()` and right boundary is `i`.",
        ],
        pseudocode: `for i in 0..n:
  while stack not empty and H[i] < H[stack.top()]:
    h = H[stack.pop()]
    w = i - stack.top() - 1
    best = max(best, h * w)
  stack.push(i)`,
        javaCode: `import java.util.*;

public class Pattern12MonotonicStack {
    public static int largestRectangleArea(int[] heights) {
        Deque<Integer> stack = new ArrayDeque<>();
        int maxArea = 0, n = heights.length;
        for (int i = 0; i <= n; i++) {
            int curH = (i == n) ? 0 : heights[i];
            while (!stack.isEmpty() && curH < heights[stack.peek()]) {
                int h = heights[stack.pop()];
                int w = stack.isEmpty() ? i : i - stack.peek() - 1;
                maxArea = Math.max(maxArea, h * w);
            }
            stack.push(i);
        }
        return maxArea;
    }
}`,
        timeComplexity: "O(n)",
        spaceComplexity: "O(n)",
        commonMistakes: ["Forgetting the trailing `0`-height sentinel at `i == n` to flush remaining bars on the stack."],
        variations: ["Largest Rectangle in Histogram", "Maximal Rectangle in 2D Binary Matrix", "Remove K Digits"],
        problems: [
          ["Largest Rectangle in Histogram", "Hard", "largest-rectangle-in-histogram"],
          ["Remove K Digits", "Medium", "remove-k-digits"],
          ["Sum of Subarray Minimums", "Medium", "sum-of-subarray-minimums"],
        ],
      }),
      buildPatternTopic({
        num: 13,
        chapterNum: 2,
        name: "Monotonic Queue",
        difficulty: "Hard",
        whenToRecognize:
          "Sliding Window Maximum/Minimum, Shortest Subarray with Sum at Least K (with negatives), or Constrained Subsequence Sum.",
        intuition:
          "A double-ended queue (`ArrayDeque`) lets you evict expired indices from the front while maintaining monotonicity at the back in O(1) amortized time.",
        steps: [
          "Poll front indices that fall outside the window constraint.",
          "Poll back indices that are dominated by the new element.",
          "Push current index to back; front of deque is the optimal extremum.",
        ],
        pseudocode: `for i in 0..n-1:
  if dq.front <= i - k: dq.popFront()
  while dq not empty and A[dq.back] <= A[i]: dq.popBack()
  dq.pushBack(i)`,
        javaCode: `import java.util.*;

public class Pattern13MonotonicQueue {
    public static int shortestSubarray(int[] nums, int k) {
        int n = nums.length, ans = n + 1;
        long[] pref = new long[n + 1];
        for (int i = 0; i < n; i++) pref[i + 1] = pref[i] + nums[i];
        Deque<Integer> dq = new ArrayDeque<>();
        for (int i = 0; i <= n; i++) {
            while (!dq.isEmpty() && pref[i] - pref[dq.peekFirst()] >= k) {
                ans = Math.min(ans, i - dq.pollFirst());
            }
            while (!dq.isEmpty() && pref[dq.peekLast()] >= pref[i]) {
                dq.pollLast();
            }
            dq.offerLast(i);
        }
        return ans <= n ? ans : -1;
    }
}`,
        timeComplexity: "O(n)",
        spaceComplexity: "O(n)",
        commonMistakes: ["Using `int[]` instead of `long[]` for prefix sums when array values are large."],
        variations: ["Sliding Window Maximum", "Shortest Subarray with Sum >= K", "Jump Game VI"],
        problems: [
          ["Sliding Window Maximum", "Hard", "sliding-window-maximum"],
          ["Shortest Subarray with Sum at Least K", "Hard", "shortest-subarray-with-sum-at-least-k"],
          ["Jump Game VI", "Medium", "jump-game-vi"],
        ],
      }),
      buildPatternTopic({
        num: 14,
        chapterNum: 2,
        name: "Next Greater Element",
        difficulty: "Medium",
        whenToRecognize:
          "Finding the first greater or smaller element to the right/left in a linear or circular array.",
        intuition:
          "For circular arrays, iterate `0` to `2 * n - 1` using `i % n` while only pushing indices during the first pass `i < n`.",
        steps: [
          "Initialize `res` filled with `-1` and an `ArrayDeque` stack of indices.",
          "Loop `i = 0` to `2 * n - 1`: pop indices where `nums[stack.peek()] < nums[i % n]`.",
          "If `i < n`, push `i`.",
        ],
        pseudocode: `for i in 0..2n-1:
  while stack and A[stack.top] < A[i % n]:
    res[stack.pop()] = A[i % n]
  if i < n: stack.push(i)`,
        javaCode: `import java.util.*;

public class Pattern14NextGreaterCircular {
    public static int[] nextGreaterElements(int[] nums) {
        int n = nums.length;
        int[] res = new int[n];
        Arrays.fill(res, -1);
        Deque<Integer> stack = new ArrayDeque<>();
        for (int i = 0; i < 2 * n; i++) {
            int num = nums[i % n];
            while (!stack.isEmpty() && nums[stack.peek()] < num) {
                res[stack.pop()] = num;
            }
            if (i < n) stack.push(i);
        }
        return res;
    }
}`,
        timeComplexity: "O(n)",
        spaceComplexity: "O(n)",
        commonMistakes: ["Pushing `i % n` on the second pass, duplicating indices on the stack."],
        variations: ["Linear Next Greater", "Circular Next Greater II", "Online Stock Span"],
        problems: [
          ["Next Greater Element I", "Easy", "next-greater-element-i"],
          ["Next Greater Element II", "Medium", "next-greater-element-ii"],
          ["Online Stock Span", "Medium", "online-stock-span"],
        ],
      }),
      buildPatternTopic({
        num: 15,
        chapterNum: 2,
        name: "Prefix/Suffix Products",
        difficulty: "Medium",
        whenToRecognize:
          "Computing `Product of Array Except Self` without using division and in O(1) extra space.",
        intuition:
          "The product of all elements except `nums[i]` equals `(product of all elements left of i) * (product of all elements right of i)`.",
        steps: [
          "Pass 1 (left to right): store running prefix product in `res[i]`.",
          "Pass 2 (right to left): multiply `res[i]` by running `suffix` scalar and update `suffix *= nums[i]`.",
        ],
        pseudocode: `pref = 1; for i in 0..n-1: res[i] = pref; pref *= A[i]
suff = 1; for i in n-1..0: res[i] *= suff; suff *= A[i]`,
        javaCode: `public class Pattern15PrefixSuffixProduct {
    public static int[] productExceptSelf(int[] nums) {
        int n = nums.length;
        int[] res = new int[n];
        int prefix = 1;
        for (int i = 0; i < n; i++) {
            res[i] = prefix;
            prefix *= nums[i];
        }
        int suffix = 1;
        for (int i = n - 1; i >= 0; i--) {
            res[i] *= suffix;
            suffix *= nums[i];
        }
        return res;
    }
}`,
        timeComplexity: "O(n)",
        spaceComplexity: "O(1) auxiliary space excluding output array",
        commonMistakes: ["Dividing total product by `nums[i]`, which throws `ArithmeticException` when `nums[i] == 0`."],
        variations: ["Product Except Self", "Prefix/Suffix Min-Max Arrays (Trapping Rain Water)"],
        problems: [
          ["Product of Array Except Self", "Medium", "product-of-array-except-self"],
          ["Trapping Rain Water", "Hard", "trapping-rain-water"],
          ["Minimum Penalty for a Shop", "Medium", "minimum-penalty-for-a-shop"],
        ],
      }),
    ],
  },
  {
    chapterId: "pat-ch-3",
    number: 3,
    title: "Chapter 3 — Linked Lists (Patterns 16–18)",
    estimatedMinutes: 35,
    summary:
      "Patterns 16–18: Fast and Slow Pointers, In-Place Reversal of a Linked List, and Merge Linked Lists.",
    revisionSummary: [
      "Patterns 16–18 solve linked list problems in O(n) time and O(1) space using Floyd's pointers, sub-list reversal, and dummy-head merging.",
    ],
    topics: [
      buildPatternTopic({
        num: 16,
        chapterNum: 3,
        name: "Fast and Slow Pointers",
        difficulty: "Easy–Medium",
        whenToRecognize:
          "Cycle detection, finding the middle node of a linked list, Palindrome Linked List, or Happy Number / Find the Duplicate Number.",
        intuition:
          "Moving `fast` at 2x the speed of `slow` finds the midpoint in one pass or catches `slow` inside any cycle.",
        steps: [
          "Initialize `slow = head, fast = head`.",
          "While `fast != null && fast.next != null`, advance `slow = slow.next` and `fast = fast.next.next`.",
        ],
        pseudocode: `slow = head, fast = head
while fast != null and fast.next != null:
  slow = slow.next
  fast = fast.next.next`,
        javaCode: `public class Pattern16FastSlowPointers {
    public static int findDuplicate(int[] nums) {
        int slow = nums[0], fast = nums[0];
        do {
            slow = nums[slow];
            fast = nums[nums[fast]];
        } while (slow != fast);
        slow = nums[0];
        while (slow != fast) {
            slow = nums[slow];
            fast = nums[fast];
        }
        return slow;
    }
}`,
        timeComplexity: "O(n)",
        spaceComplexity: "O(1)",
        commonMistakes: ["Not guarding `fast != null && fast.next != null`."],
        variations: ["Middle of Linked List", "Cycle Start Node", "Find Duplicate Number (Implicit Graph)"],
        problems: [
          ["Linked List Cycle II", "Medium", "linked-list-cycle-ii"],
          ["Middle of the Linked List", "Easy", "middle-of-the-linked-list"],
          ["Find the Duplicate Number", "Medium", "find-the-duplicate-number"],
        ],
      }),
      buildPatternTopic({
        num: 17,
        chapterNum: 3,
        name: "In-place Reversal",
        difficulty: "Medium–Hard",
        whenToRecognize:
          "Reverse Linked List II (sub-segment `[left, right]`), Reverse Nodes in k-Group, or Palindrome Linked List second-half reversal.",
        intuition:
          "Using a `dummy` node before `head` and head-insertion splicing reverses any sub-segment `[left, right]` in a single pass with O(1) space.",
        steps: [
          "Advance `pre` to the node immediately before position `left`.",
          "Set `curr = pre.next`; repeat `right - left` times: move `curr.next` to the front (`pre.next`).",
        ],
        pseudocode: `for i in 1..(right - left):
  move = curr.next
  curr.next = move.next
  move.next = pre.next
  pre.next = move`,
        javaCode: `public class Pattern17InPlaceReversal {
    public static class ListNode { int val; ListNode next; ListNode(int v) { val = v; } }

    public static ListNode reverseBetween(ListNode head, int left, int right) {
        ListNode dummy = new ListNode(0);
        dummy.next = head;
        ListNode pre = dummy;
        for (int i = 1; i < left; i++) pre = pre.next;
        ListNode curr = pre.next;
        for (int i = 0; i < right - left; i++) {
            ListNode move = curr.next;
            curr.next = move.next;
            move.next = pre.next;
            pre.next = move;
        }
        return dummy.next;
    }
}`,
        timeComplexity: "O(n)",
        spaceComplexity: "O(1)",
        commonMistakes: ["Losing the reference to the node before `left` when `left == 1` (solved by `dummy`)."],
        variations: ["Full Reversal", "Sublist Reversal [L, R]", "Reverse Nodes in k-Group"],
        problems: [
          ["Reverse Linked List", "Easy", "reverse-linked-list"],
          ["Reverse Linked List II", "Medium", "reverse-linked-list-ii"],
          ["Reverse Nodes in k-Group", "Hard", "reverse-nodes-in-k-group"],
        ],
      }),
      buildPatternTopic({
        num: 18,
        chapterNum: 3,
        name: "Merge Linked Lists",
        difficulty: "Medium–Hard",
        whenToRecognize:
          "Merging two sorted lists, bottom-up/top-down Merge Sort on a linked list, or Reorder List (`L0 -> Ln -> L1 -> Ln-1`).",
        intuition:
          "A `dummy` head and `tail` pointer let you weave two or more lists together in O(1) auxiliary space.",
        steps: [
          "Create `ListNode dummy = new ListNode(0), tail = dummy`.",
          "Attach the smaller head to `tail.next` and advance.",
          "Attach any remaining suffix at the end.",
        ],
        pseudocode: `dummy = Node(0); tail = dummy
while l1 and l2:
  if l1.val <= l2.val: tail.next = l1; l1 = l1.next
  else: tail.next = l2; l2 = l2.next
  tail = tail.next
tail.next = l1 ? l1 : l2`,
        javaCode: `public class Pattern18MergeLists {
    public static class ListNode { int val; ListNode next; ListNode(int v) { val = v; } }

    public static ListNode sortList(ListNode head) {
        if (head == null || head.next == null) return head;
        ListNode slow = head, fast = head.next;
        while (fast != null && fast.next != null) {
            slow = slow.next;
            fast = fast.next.next;
        }
        ListNode mid = slow.next;
        slow.next = null;
        return merge(sortList(head), sortList(mid));
    }

    private static ListNode merge(ListNode a, ListNode b) {
        ListNode dummy = new ListNode(0), t = dummy;
        while (a != null && b != null) {
            if (a.val <= b.val) { t.next = a; a = a.next; }
            else { t.next = b; b = b.next; }
            t = t.next;
        }
        t.next = (a != null) ? a : b;
        return dummy.next;
    }
}`,
        timeComplexity: "O(n log n) for Sort List; O(n) for 2-way merge",
        spaceComplexity: "O(log n) recursion stack or O(1) bottom-up",
        commonMistakes: ["Initializing `fast = head` instead of `fast = head.next` in 2-node list splitting, causing infinite recursion."],
        variations: ["Merge Two Sorted Lists", "Sort List (Merge Sort)", "Reorder List"],
        problems: [
          ["Merge Two Sorted Lists", "Easy", "merge-two-sorted-lists"],
          ["Sort List", "Medium", "sort-list"],
          ["Reorder List", "Medium", "reorder-list"],
        ],
      }),
    ],
  },
  {
    chapterId: "pat-ch-4",
    number: 4,
    title: "Chapter 4 — Trees and Graphs (Patterns 19–27)",
    estimatedMinutes: 70,
    summary:
      "Patterns 19–27: Tree DFS, Tree BFS, Binary Search Tree Patterns, Graph DFS, Graph BFS, Topological Sort, Union Find / DSU, Shortest Path (Dijkstra), and Minimum Spanning Tree.",
    revisionSummary: [
      "Patterns 19–27 cover all hierarchical and network traversal paradigms: DFS postorder aggregation, multi-source BFS, BST inorder/pruning, DAG ordering, DSU, Dijkstra, and Kruskal/Prim MST.",
    ],
    topics: [
      buildPatternTopic({
        num: 19,
        chapterNum: 4,
        name: "Tree DFS",
        difficulty: "Medium–Hard",
        whenToRecognize:
          "Path sums, Binary Tree Maximum Path Sum, Lowest Common Ancestor, or subtree height/serialization.",
        intuition:
          "Compute left and right subtree contributions via postorder DFS, update a global best for paths splitting at `node`, and return the best single-branch extension to `node`'s parent.",
        steps: [
          "Base case: `if (node == null) return 0;`.",
          "Recursively compute `leftGain = Math.max(0, dfs(node.left))` and `rightGain = Math.max(0, dfs(node.right))`.",
          "Update `maxSum = Math.max(maxSum, node.val + leftGain + rightGain)` and return `node.val + Math.max(leftGain, rightGain)`.",
        ],
        pseudocode: `dfs(node):
  if not node: return 0
  L = max(0, dfs(node.left))
  R = max(0, dfs(node.right))
  best = max(best, node.val + L + R)
  return node.val + max(L, R)`,
        javaCode: `public class Pattern19TreeDFS {
    public static class TreeNode { int val; TreeNode left, right; }
    private int maxSum;

    public int maxPathSum(TreeNode root) {
        maxSum = Integer.MIN_VALUE;
        gain(root);
        return maxSum;
    }

    private int gain(TreeNode node) {
        if (node == null) return 0;
        int left = Math.max(0, gain(node.left));
        int right = Math.max(0, gain(node.right));
        maxSum = Math.max(maxSum, node.val + left + right);
        return node.val + Math.max(left, right);
    }
}`,
        timeComplexity: "O(n)",
        spaceComplexity: "O(h) call stack",
        commonMistakes: ["Returning `node.val + left + right` to the parent (a valid path cannot fork at two different ancestors!)."],
        variations: ["Binary Tree Maximum Path Sum", "Path Sum III (Prefix Sum on Tree)", "Serialize & Deserialize"],
        problems: [
          ["Binary Tree Maximum Path Sum", "Hard", "binary-tree-maximum-path-sum"],
          ["Path Sum III", "Medium", "path-sum-iii"],
          ["Lowest Common Ancestor of a Binary Tree", "Medium", "lowest-common-ancestor-of-a-binary-tree"],
        ],
      }),
      buildPatternTopic({
        num: 20,
        chapterNum: 4,
        name: "Tree BFS",
        difficulty: "Medium",
        whenToRecognize:
          "Level Order Traversal, Binary Tree Right Side View, Zigzag Level Order, or Minimum Depth of Binary Tree.",
        intuition:
          "Snapshotting `int levelSize = queue.size()` at the start of each `while` iteration cleanly groups nodes by depth level.",
        steps: [
          "Enqueue `root` into an `ArrayDeque`.",
          "While queue is not empty, read `size = q.size()` and loop `i = 0..size-1`.",
          "Record level values and enqueue non-null children.",
        ],
        pseudocode: `q = [root]
while q:
  sz = q.size()
  for i in 0..sz-1:
    u = q.poll()
    enqueue children of u`,
        javaCode: `import java.util.*;

public class Pattern20TreeBFS {
    public static class TreeNode { int val; TreeNode left, right; }

    public static List<Integer> rightSideView(TreeNode root) {
        List<Integer> view = new ArrayList<>();
        if (root == null) return view;
        Queue<TreeNode> q = new ArrayDeque<>();
        q.offer(root);
        while (!q.isEmpty()) {
            int size = q.size();
            for (int i = 0; i < size; i++) {
                TreeNode curr = q.poll();
                if (i == size - 1) view.add(curr.val);
                if (curr.left != null) q.offer(curr.left);
                if (curr.right != null) q.offer(curr.right);
            }
        }
        return view;
    }
}`,
        timeComplexity: "O(n)",
        spaceComplexity: "O(w) where w is max tree width",
        commonMistakes: ["Reading `q.size()` directly in the `for` condition (`i < q.size()`) as `q` grows inside the loop."],
        variations: ["Level Order", "Right Side View", "Zigzag Level Order"],
        problems: [
          ["Binary Tree Level Order Traversal", "Medium", "binary-tree-level-order-traversal"],
          ["Binary Tree Right Side View", "Medium", "binary-tree-right-side-view"],
          ["Binary Tree Zigzag Level Order Traversal", "Medium", "binary-tree-zigzag-level-order-traversal"],
        ],
      }),
      buildPatternTopic({
        num: 21,
        chapterNum: 4,
        name: "Binary Search Tree Patterns",
        difficulty: "Medium",
        whenToRecognize:
          "Kth Smallest Element in a BST, Validate BST, LCA of a BST, or Inorder Successor.",
        intuition:
          "An inorder traversal (`Left -> Root -> Right`) of a BST visits keys in strictly ascending sorted order, and comparisons with `root.val` prune half the tree in O(h).",
        steps: [
          "For ordered rank queries, use iterative Inorder traversal with a stack.",
          "For search/LCA/split, compare target(s) with `curr.val` to branch left or right in O(h).",
        ],
        pseudocode: `while curr or stack:
  while curr: stack.push(curr); curr = curr.left
  curr = stack.pop()
  if --k == 0: return curr.val
  curr = curr.right`,
        javaCode: `import java.util.*;

public class Pattern21BST {
    public static class TreeNode { int val; TreeNode left, right; }

    public static int kthSmallest(TreeNode root, int k) {
        Deque<TreeNode> stack = new ArrayDeque<>();
        TreeNode curr = root;
        while (curr != null || !stack.isEmpty()) {
            while (curr != null) { stack.push(curr); curr = curr.left; }
            curr = stack.pop();
            if (--k == 0) return curr.val;
            curr = curr.right;
        }
        return -1;
    }
}`,
        timeComplexity: "O(H + k) for Kth Smallest; O(H) for BST LCA",
        spaceComplexity: "O(H)",
        commonMistakes: ["Traversing both subtrees in BST LCA instead of branching by value comparison."],
        variations: ["Kth Smallest in BST", "Validate BST", "Delete Node in a BST"],
        problems: [
          ["Kth Smallest Element in a BST", "Medium", "kth-smallest-element-in-a-bst"],
          ["Validate Binary Search Tree", "Medium", "validate-binary-search-tree"],
          ["Delete Node in a BST", "Medium", "delete-node-in-a-bst"],
        ],
      }),
      buildPatternTopic({
        num: 22,
        chapterNum: 4,
        name: "Graph DFS",
        difficulty: "Medium",
        whenToRecognize:
          "Connected components, Number of Islands, Clone Graph, Pacific Atlantic Water Flow, or cycle detection.",
        intuition:
          "DFS explores as deep as possible along each component branch, marking vertices visited so every vertex and edge is processed once.",
        steps: [
          "Maintain a `visited` array/set (or sink visited land cells in-place).",
          "From each unvisited node, recursively DFS all valid neighbors.",
        ],
        pseudocode: `dfs(r, c):
  if outOfBounds or grid[r][c] == '0': return
  grid[r][c] = '0'
  for (dr, dc) in DIRS: dfs(r + dr, c + dc)`,
        javaCode: `public class Pattern22GraphDFS {
    public static int numIslands(char[][] grid) {
        int count = 0;
        for (int r = 0; r < grid.length; r++) {
            for (int c = 0; c < grid[0].length; c++) {
                if (grid[r][c] == '1') {
                    count++;
                    sink(grid, r, c);
                }
            }
        }
        return count;
    }
    private static void sink(char[][] g, int r, int c) {
        if (r < 0 || r >= g.length || c < 0 || c >= g[0].length || g[r][c] != '1') return;
        g[r][c] = '0';
        sink(g, r + 1, c); sink(g, r - 1, c); sink(g, r, c + 1); sink(g, r, c - 1);
    }
}`,
        timeComplexity: "O(V + E)",
        spaceComplexity: "O(V) recursion stack",
        commonMistakes: ["Not cloning neighbor references via a `Map<Node, Node>` in Clone Graph."],
        variations: ["Connected Components", "Reverse Border DFS (Pacific Atlantic)", "Clone Graph"],
        problems: [
          ["Number of Islands", "Medium", "number-of-islands"],
          ["Clone Graph", "Medium", "clone-graph"],
          ["Pacific Atlantic Water Flow", "Medium", "pacific-atlantic-water-flow"],
        ],
      }),
      buildPatternTopic({
        num: 23,
        chapterNum: 4,
        name: "Graph BFS (Multi-Source & Shortest Path)",
        difficulty: "Medium–Hard",
        whenToRecognize:
          "Shortest path in an unweighted grid/graph, Rotting Oranges (multi-source BFS), 01 Matrix, or Word Ladder.",
        intuition:
          "Enqueuing all initial sources at distance 0 into the BFS queue simultaneously spreads a wavefront that reaches every cell in its exact minimum number of steps.",
        steps: [
          "Push all starting source nodes into `Queue` and mark them visited.",
          "Process layer by layer (`size = q.size()`), incrementing `steps++` after each layer.",
        ],
        pseudocode: `q = [all initial sources]
while q:
  for _ in 0..q.size()-1:
    expand neighbors not yet visited
  steps++`,
        javaCode: `import java.util.*;

public class Pattern23GraphBFS {
    public static int orangesRotting(int[][] grid) {
        int m = grid.length, n = grid[0].length, fresh = 0, minutes = 0;
        Queue<int[]> q = new ArrayDeque<>();
        for (int r = 0; r < m; r++) {
            for (int c = 0; c < n; c++) {
                if (grid[r][c] == 2) q.offer(new int[]{r, c});
                else if (grid[r][c] == 1) fresh++;
            }
        }
        int[][] dirs = {{1,0},{-1,0},{0,1},{0,-1}};
        while (!q.isEmpty() && fresh > 0) {
            minutes++;
            for (int sz = q.size(); sz > 0; sz--) {
                int[] cur = q.poll();
                for (int[] d : dirs) {
                    int nr = cur[0] + d[0], nc = cur[1] + d[1];
                    if (nr >= 0 && nr < m && nc >= 0 && nc < n && grid[nr][nc] == 1) {
                        grid[nr][nc] = 2;
                        fresh--;
                        q.offer(new int[]{nr, nc});
                    }
                }
            }
        }
        return fresh == 0 ? minutes : -1;
    }
}`,
        timeComplexity: "O(V + E)",
        spaceComplexity: "O(V)",
        commonMistakes: ["Running a separate BFS from every source instead of a single Multi-Source BFS."],
        variations: ["Multi-Source Grid BFS", "Bidirectional BFS (Word Ladder)", "0-1 BFS with Deque"],
        problems: [
          ["Rotting Oranges", "Medium", "rotting-oranges"],
          ["01 Matrix", "Medium", "01-matrix"],
          ["Word Ladder", "Hard", "word-ladder"],
        ],
      }),
      buildPatternTopic({
        num: 24,
        chapterNum: 4,
        name: "Topological Sort",
        difficulty: "Medium–Hard",
        whenToRecognize:
          "Task/course scheduling with prerequisites, build order, Alien Dictionary character ordering, or longest path in a DAG.",
        intuition:
          "Nodes with `indegree == 0` have no unmet dependencies and can be scheduled immediately; removing their outgoing edges unlocks the next layer of `indegree == 0` nodes.",
        steps: [
          "Build adjacency list `u -> v` and `indegree[v]++`.",
          "Push all nodes with `indegree == 0` into a queue.",
          "Pop `u`, append to topological order, and if `--indegree[v] == 0`, enqueue `v`.",
        ],
        pseudocode: `q = [u for u in V if indegree[u] == 0]
while q:
  u = q.poll(); order.add(u)
  for v in adj[u]:
    if --indegree[v] == 0: q.offer(v)`,
        javaCode: `import java.util.*;

public class Pattern24TopologicalSort {
    public static boolean canFinish(int numCourses, int[][] prerequisites) {
        List<List<Integer>> adj = new ArrayList<>();
        int[] indeg = new int[numCourses];
        for (int i = 0; i < numCourses; i++) adj.add(new ArrayList<>());
        for (int[] p : prerequisites) { adj.get(p[1]).add(p[0]); indeg[p[0]]++; }
        Queue<Integer> q = new ArrayDeque<>();
        for (int i = 0; i < numCourses; i++) if (indeg[i] == 0) q.offer(i);
        int visited = 0;
        while (!q.isEmpty()) {
            int u = q.poll();
            visited++;
            for (int v : adj.get(u)) if (--indeg[v] == 0) q.offer(v);
        }
        return visited == numCourses;
    }
}`,
        timeComplexity: "O(V + E)",
        spaceComplexity: "O(V + E)",
        commonMistakes: ["Reversing edge direction `p[0] -> p[1]` instead of `p[1] -> p[0]`."],
        variations: ["Kahn's BFS Indegree", "DAG Dynamic Programming", "Parallel Courses"],
        problems: [
          ["Course Schedule", "Medium", "course-schedule"],
          ["Course Schedule II", "Medium", "course-schedule-ii"],
          ["Find Eventual Safe States", "Medium", "find-eventual-safe-states"],
        ],
      }),
      buildPatternTopic({
        num: 25,
        chapterNum: 4,
        name: "Union Find / DSU",
        difficulty: "Medium–Hard",
        whenToRecognize:
          "Dynamic connectivity, counting connected components, Redundant Connection cycle detection, or Accounts Merge.",
        intuition:
          "Path compression flattens trees on `find(x)` and union-by-rank attaches shorter trees under taller roots, giving near-constant O(alpha(n)) time.",
        steps: [
          "Initialize `parent[i] = i` and `rank[i] = 0`.",
          "Implement `find(x)` with path compression `parent[x] = find(parent[x])`.",
          "Implement `union(a, b)` merging roots `ra` and `rb` by rank.",
        ],
        pseudocode: `find(x): return parent[x] == x ? x : (parent[x] = find(parent[x]))
union(a, b):
  ra = find(a), rb = find(b)
  if ra == rb: return false
  link by rank; return true`,
        javaCode: `public class Pattern25UnionFind {
    public static int[] findRedundantConnection(int[][] edges) {
        int n = edges.length;
        int[] parent = new int[n + 1];
        for (int i = 1; i <= n; i++) parent[i] = i;
        for (int[] e : edges) {
            int ra = find(parent, e[0]), rb = find(parent, e[1]);
            if (ra == rb) return e;
            parent[ra] = rb;
        }
        return new int[0];
    }
    private static int find(int[] p, int x) {
        return p[x] == x ? x : (p[x] = find(p, p[x]));
    }
}`,
        timeComplexity: "O(E * alpha(V))",
        spaceComplexity: "O(V)",
        commonMistakes: ["Comparing `parent[a] == parent[b]` directly without calling `find(a) == find(b)`."],
        variations: ["Cycle Detection in Undirected Graph", "Accounts Merge", "Number of Provinces"],
        problems: [
          ["Redundant Connection", "Medium", "redundant-connection"],
          ["Accounts Merge", "Medium", "accounts-merge"],
          ["Number of Provinces", "Medium", "number-of-provinces"],
        ],
      }),
      buildPatternTopic({
        num: 26,
        chapterNum: 4,
        name: "Shortest Path (Dijkstra & Bellman-Ford)",
        difficulty: "Medium–Hard",
        whenToRecognize:
          "Minimum cost/time path in a weighted graph (Network Delay Time, Path With Minimum Effort, Cheapest Flights Within K Stops).",
        intuition:
          "Dijkstra greedily expands the unfinalized node with minimum distance using a Min-Heap; when edge count is constrained (`<= K` stops), use Bellman-Ford relaxation.",
        steps: [
          "Initialize `dist` with `INF`, `dist[src] = 0`, and push `(src, 0)` into a Min-Heap.",
          "Pop `(u, d)`; if `d > dist[u]` continue.",
          "For each edge `(u, v, w)`, if `d + w < dist[v]`, update `dist[v]` and push `(v, dist[v])`.",
        ],
        pseudocode: `pq.push((0, src))
while pq:
  (d, u) = pq.pop()
  if d > dist[u]: continue
  for (v, w) in adj[u]:
    if d + w < dist[v]: dist[v] = d + w; pq.push((dist[v], v))`,
        javaCode: `import java.util.*;

public class Pattern26ShortestPath {
    public static int networkDelayTime(int[][] times, int n, int k) {
        List<List<int[]>> adj = new ArrayList<>();
        for (int i = 0; i <= n; i++) adj.add(new ArrayList<>());
        for (int[] t : times) adj.get(t[0]).add(new int[]{t[1], t[2]});
        int[] dist = new int[n + 1];
        Arrays.fill(dist, Integer.MAX_VALUE);
        dist[k] = 0;
        PriorityQueue<int[]> pq = new PriorityQueue<>(Comparator.comparingInt(a -> a[1]));
        pq.offer(new int[]{k, 0});
        while (!pq.isEmpty()) {
            int[] cur = pq.poll();
            int u = cur[0], d = cur[1];
            if (d > dist[u]) continue;
            for (int[] e : adj.get(u)) {
                if (d + e[1] < dist[e[0]]) {
                    dist[e[0]] = d + e[1];
                    pq.offer(new int[]{e[0], dist[e[0]]});
                }
            }
        }
        int max = 0;
        for (int i = 1; i <= n; i++) {
            if (dist[i] == Integer.MAX_VALUE) return -1;
            max = Math.max(max, dist[i]);
        }
        return max;
    }
}`,
        timeComplexity: "O((V + E) log V)",
        spaceComplexity: "O(V + E)",
        commonMistakes: ["Omitting the `if (d > dist[u]) continue;` guard, which degrades performance on dense graphs."],
        variations: ["Standard Dijkstra", "Minimax Path (Path With Minimum Effort)", "Bellman-Ford K Stops"],
        problems: [
          ["Network Delay Time", "Medium", "network-delay-time"],
          ["Path With Minimum Effort", "Medium", "path-with-minimum-effort"],
          ["Cheapest Flights Within K Stops", "Medium", "cheapest-flights-within-k-stops"],
        ],
      }),
      buildPatternTopic({
        num: 27,
        chapterNum: 4,
        name: "Minimum Spanning Tree (Kruskal & Prim)",
        difficulty: "Medium",
        whenToRecognize:
          "Connecting all points/cities with minimum total edge weight without cycles (`Min Cost to Connect All Points`).",
        intuition:
          "Kruskal sorts edges by weight and adds edges that connect two previously disconnected components via DSU; Prim grows a single tree from vertex 0 using a Min-Heap.",
        steps: [
          "Connect `n` vertices using `n - 1` cheapest non-cycle edges.",
          "For dense complete graphs (like 2D Manhattan points), Prim's O(V^2) array scan avoids allocating O(V^2) heap edges.",
        ],
        pseudocode: `sort edges by weight
for (u, v, w) in edges:
  if dsu.union(u, v):
    mstCost += w
    if (++edgesUsed == n - 1) break`,
        javaCode: `import java.util.*;

public class Pattern27MST {
    public static int minCostConnectPoints(int[][] points) {
        int n = points.length, cost = 0, connected = 0;
        boolean[] inMST = new boolean[n];
        int[] minDist = new int[n];
        Arrays.fill(minDist, Integer.MAX_VALUE);
        minDist[0] = 0;

        while (connected < n) {
            int u = -1;
            for (int i = 0; i < n; i++) {
                if (!inMST[i] && (u == -1 || minDist[i] < minDist[u])) u = i;
            }
            inMST[u] = true;
            cost += minDist[u];
            connected++;
            for (int v = 0; v < n; v++) {
                if (!inMST[v]) {
                    int d = Math.abs(points[u][0] - points[v][0]) + Math.abs(points[u][1] - points[v][1]);
                    minDist[v] = Math.min(minDist[v], d);
                }
            }
        }
        return cost;
    }
}`,
        timeComplexity: "O(E log E) Kruskal or O(V^2) dense Prim",
        spaceComplexity: "O(V)",
        commonMistakes: ["Not checking `connected == n - 1` to detect disconnected graphs when edges are sparse."],
        variations: ["Kruskal's DSU MST", "Prim's Dense MST", "Critical and Pseudo-Critical Edges in MST"],
        problems: [
          ["Min Cost to Connect All Points", "Medium", "min-cost-to-connect-all-points"],
          ["Find Critical and Pseudo-Critical Edges in Minimum Spanning Tree", "Hard", "find-critical-and-pseudo-critical-edges-in-minimum-spanning-tree"],
          ["Optimize Water Distribution in a Village", "Hard", "optimize-water-distribution-in-a-village"],
        ],
      }),
    ],
  },
];
export { buildPatternTopic };
