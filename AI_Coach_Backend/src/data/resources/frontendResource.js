/**
 * RESOURCE 3 — FRONTEND INTERVIEW ROADMAP
 * Complete 8-Chapter Frontend Engineering, React & Machine Coding Library
 */

export const frontendResource = {
  id: 3,
  slug: "frontend-interview-roadmap",
  category: "Frontend",
  type: "ROADMAP",
  title: "Frontend Interview Roadmap",
  description:
    "A structured path covering JavaScript, React, browser fundamentals and frontend architecture.",
  topics: "JavaScript · React · Web",
  level: "BEGINNER",
  time: "30 min",
  estimatedHours: "14 hrs full mastery",
  icon: "⌘",
  tags: [
    "Frontend",
    "HTML5",
    "Accessibility",
    "ARIA",
    "SEO",
    "CSS",
    "Flexbox",
    "CSS Grid",
    "Specificity",
    "JavaScript",
    "Closures",
    "Prototypes",
    "Event Loop",
    "Promises",
    "Async/Await",
    "DOM",
    "Event Delegation",
    "CORS",
    "Critical Rendering Path",
    "React",
    "Hooks",
    "useEffect",
    "useMemo",
    "Core Web Vitals",
    "Machine Coding",
    "Debounced Search",
    "Infinite Scroll",
    "Kanban Board",
  ],
  externalReferences: [
    {
      title: "MDN Web Docs — JavaScript & Web APIs Reference",
      url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript",
      source: "MDN Web Docs",
    },
    {
      title: "React Official Documentation (react.dev)",
      url: "https://react.dev/reference/react",
      source: "React Documentation",
    },
    {
      title: "web.dev — Core Web Vitals & Performance",
      url: "https://web.dev/articles/vitals",
      source: "Google web.dev",
    },
  ],
  chapters: [
    {
      chapterId: "fe-ch-1",
      number: 1,
      title: "Chapter 1 — HTML",
      estimatedMinutes: 30,
      summary:
        "Master Semantic HTML5 elements, accessible form architecture, WCAG/ARIA rules, technical SEO metadata, and modern HTML5 APIs.",
      revisionSummary: [
        "Prefer native semantic elements (`<button>`, `<nav>`, `<main>`, `<article>`, `<dialog>`) over `<div role='button'>` because native elements provide keyboard focus, Enter/Space activation, and screen-reader semantics automatically.",
        "Every form input must have an associated `<label for='id'>` or `aria-label`.",
      ],
      topics: [
        {
          topicId: "fe-ch1-t1",
          title: "Semantic HTML, Accessible Forms, ARIA, SEO & HTML5 APIs",
          definition:
            "Semantic HTML structures documents using meaningful tags that convey document hierarchy to browsers, assistive screen readers (Accessibility Tree), and search engine crawlers.",
          intuition:
            "A `<div onClick={...}>` cannot be tabbed to with the keyboard or triggered with the Spacebar unless you manually add `tabIndex={0}`, `role='button'`, and `onKeyDown` handlers. A native `<button type='button'>` gives you all three for free.",
          explanation:
            "1. Landmarks: `<header>`, `<nav>`, `<main>`, `<aside>`, `<section>`, `<article>`, `<footer>`.\n2. Forms: Always pair `<label htmlFor='email'>` with `<input id='email'>`, use `aria-invalid` and `aria-describedby` for accessible inline error messages, and specify `type='button'` on non-submit buttons inside forms.\n3. SEO: Unique `<title>`, `<meta name='description'>`, single `<h1>`, canonical URLs, OpenGraph tags, and JSON-LD structured data.",
          codeLanguage: "html",
          codeExample: `<main aria-labelledby="checkout-heading">
  <h1 id="checkout-heading">Complete Your Registration</h1>
  <form novalidate>
    <div class="form-field">
      <label for="user-email">Work Email</label>
      <input
        id="user-email"
        name="email"
        type="email"
        autocomplete="email"
        required
        aria-required="true"
        aria-describedby="email-error"
      />
      <span id="email-error" role="alert" aria-live="polite"></span>
    </div>
    <button type="submit">Create Account</button>
  </form>
</main>`,
          timeComplexity: "O(1) DOM Accessibility Tree construction per node",
          spaceComplexity: "Minimal semantic markup footprint",
          commonMistakes: [
            "Omitting `type='button'` on a button inside a `<form>`, causing it to default to `type='submit'` and reload the page.",
            "Using placeholder text as a substitute for a visible `<label>`.",
          ],
          interviewQuestions: [
            {
              question:
                "What is the difference between `<script>`, `<script async>`, and `<script defer>`?",
              answer:
                "Standard `<script>` pauses HTML parsing while downloading and executing. `async` downloads in parallel and executes immediately upon download (pausing HTML parsing, order not guaranteed). `defer` downloads in parallel and executes in document order only after HTML parsing finishes (before `DOMContentLoaded`).",
            },
          ],
          practiceProblems: [
            {
              title: "MDN Accessibility — WAI-ARIA Basics",
              difficulty: "Easy",
              url: "https://developer.mozilla.org/en-US/docs/Learn/Accessibility/WAI-ARIA_basics",
              platform: "MDN",
            },
          ],
        },
      ],
    },
    {
      chapterId: "fe-ch-2",
      number: 2,
      title: "Chapter 2 — CSS",
      estimatedMinutes: 40,
      summary:
        "Master the CSS Box Model, specificity calculation, Flexbox vs Grid, positioning & stacking contexts, responsive media/container queries, GPU-accelerated animations, and CSS custom properties.",
      revisionSummary: [
        "`box-sizing: border-box` includes `padding` and `border` inside the declared `width` and `height`.",
        "Specificity is scored as `(inline, #id, .class/:pseudo-class/[attr], element/::pseudo-element)` — e.g., `#nav .item:hover` is `(0, 1, 2, 0)`.",
        "Animate only `transform` and `opacity` on the compositor thread to avoid expensive Layout (reflow) and Paint recalculations.",
      ],
      topics: [
        {
          topicId: "fe-ch2-t1",
          title:
            "Box Model, Specificity, Flexbox, CSS Grid, Positioning, Responsive Design & Variables",
          definition:
            "CSS controls layout geometry, visual styling, responsive adaptation, and compositor animations across viewports.",
          intuition:
            "Use Flexbox for 1-dimensional content alignment along a single row or column; use CSS Grid (`grid-template-columns: repeat(auto-fill, minmax(260px, 1fr))`) for 2-dimensional page and card grids.",
          explanation:
            "Positioning: `static` (normal flow), `relative` (offset relative to self, creates positioning context), `absolute` (positioned relative to nearest non-static ancestor or `transform`/`filter` container), `fixed` (viewport-relative unless ancestor has `transform`), `sticky` (toggles between relative and fixed at scroll threshold; fails if any ancestor has `overflow: hidden`).",
          codeLanguage: "css",
          codeExample: `:root {
  --bg-surface: #121213;
  --accent-gold: #c9a24b;
  --card-gap: 16px;
}

*, *::before, *::after {
  box-sizing: border-box;
}

/* Responsive 2D Grid without media queries */
.responsive-card-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr));
  gap: var(--card-gap);
}

/* Compositor-only smooth hover transition */
.card {
  background: var(--bg-surface);
  border: 1px solid rgba(201, 162, 75, 0.16);
  transition: transform 180ms ease, opacity 180ms ease;
}

.card:hover {
  transform: translateY(-2px);
}`,
          timeComplexity: "O(1) compositor transform vs O(N) DOM reflow on width/top animation",
          spaceComplexity: "GPU layer memory for promoted elements",
          commonMistakes: [
            "Using `position: sticky` inside a parent wrapper that has `overflow: hidden`, which prevents the sticky element from tracking the outer scroll container.",
            "Forgetting `min-width: 0` on a flex or grid child containing `text-overflow: ellipsis`, causing it to overflow its track.",
          ],
          interviewQuestions: [
            {
              question:
                "Why can an element with `z-index: 9999` still appear behind an element with `z-index: 2`?",
              answer:
                "`z-index` is only compared within the same Stacking Context. If the `z-index: 9999` element is inside a parent stacking context whose `z-index` is `1` (created by `position` + `z-index`, `opacity < 1`, or `transform`), the entire parent group renders below the sibling stacking context with `z-index: 2`.",
            },
          ],
          practiceProblems: [
            {
              title: "MDN CSS Grid Layout Guide",
              difficulty: "Easy",
              url: "https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_grid_layout",
              platform: "MDN",
            },
          ],
        },
      ],
    },
    {
      chapterId: "fe-ch-3",
      number: 3,
      title: "Chapter 3 — JavaScript Fundamentals",
      estimatedMinutes: 55,
      summary:
        "Master lexical scope, hoisting & TDZ, closures, prototypal inheritance, `this` binding rules, the Event Loop (microtasks vs macrotasks), Promises, async/await, array methods, and ES6+ features.",
      revisionSummary: [
        "Event Loop order per tick: Execute call stack -> Drain ALL Microtasks (`Promise.then`, `queueMicrotask`, `MutationObserver`) -> Render if needed -> Execute ONE Macrotask (`setTimeout`, `setInterval`, I/O).",
        "`this` in a regular function is determined at call time (implicit, explicit `call/apply/bind`, `new`, or global/`undefined`); arrow functions capture `this` lexically from their enclosing scope.",
      ],
      topics: [
        {
          topicId: "fe-ch3-t1",
          title:
            "Closures, Hoisting, Prototypes, `this`, Event Loop, Promises & Async/Await",
          definition:
            "A closure is the combination of a function and the lexical environment within which that function was declared, allowing inner functions to retain access to outer variables even after the outer function returns.",
          intuition:
            "JavaScript is single-threaded for JS execution, yet handles thousands of concurrent network calls without blocking the UI by delegating timers and I/O to browser Web APIs and scheduling callbacks through the Microtask and Macrotask queues.",
          explanation:
            "1. Hoisting & TDZ: `var` declarations are initialized to `undefined`; `let` and `const` are hoisted into the Temporal Dead Zone (TDZ) and throw `ReferenceError` if accessed before initialization.\n2. Promises: `Promise.all` rejects immediately on first failure; `Promise.allSettled` waits for all and returns `{status, value|reason}`; `Promise.race` settles with the first settled promise; `Promise.any` resolves with the first fulfilled promise.",
          codeLanguage: "javascript",
          codeExample: `// 1. Custom Debounce using Closure — Essential Interview Implementation
export function debounce(fn, delayMs) {
  let timerId = null;
  return function (...args) {
    const context = this;
    clearTimeout(timerId);
    timerId = setTimeout(() => {
      fn.apply(context, args);
    }, delayMs);
  };
}

// 2. Custom Promise.all Polyfill
export function promiseAll(iterable) {
  return new Promise((resolve, reject) => {
    const items = Array.from(iterable);
    if (items.length === 0) return resolve([]);
    const results = new Array(items.length);
    let completed = 0;

    items.forEach((item, index) => {
      Promise.resolve(item)
        .then((value) => {
          results[index] = value;
          completed += 1;
          if (completed === items.length) resolve(results);
        })
        .catch(reject);
    });
  });
}`,
          timeComplexity: "O(N) Promise tracking in Promise.all",
          spaceComplexity: "O(1) timer reference in debounce closure",
          commonMistakes: [
            "Using `await` inside a `forEach` callback (`items.forEach(async item => await save(item))`), which fires all promises in parallel without awaiting completion (use `for...of` for sequential or `Promise.all(items.map(...))` for parallel).",
          ],
          interviewQuestions: [
            {
              question:
                "What is the exact console output of:\n`console.log('1'); setTimeout(() => console.log('2'), 0); Promise.resolve().then(() => console.log('3')); console.log('4');`?",
              answer:
                "`1`, `4`, `3`, `2`. Synchronous logs `1` and `4` run first on the call stack. Then the Microtask queue drains completamente (`3` from `Promise.then`) before the Event Loop picks up the first Macrotask (`2` from `setTimeout`).",
            },
          ],
          practiceProblems: [
            {
              title: "Debounce (JavaScript Concurrency)",
              difficulty: "Medium",
              url: "https://leetcode.com/problems/debounce/",
              platform: "LeetCode",
            },
            {
              title: "Execute Asynchronous Functions in Parallel (Promise.all)",
              difficulty: "Medium",
              url: "https://leetcode.com/problems/execute-asynchronous-functions-in-parallel/",
              platform: "LeetCode",
            },
          ],
        },
      ],
      quiz: {
        quizId: "fe-ch3-quiz",
        title: "JavaScript Event Loop, Closures & Promises Quiz",
        questions: [
          {
            id: "q1",
            type: "javascript_output",
            prompt:
              "What is logged by:\n`Promise.resolve().then(() => console.log('A')); setTimeout(() => console.log('B'), 0); console.log('C');`?",
            options: ["A, B, C", "C, A, B", "C, B, A", "A, C, B"],
            correctIndex: 1,
            topic: "Event Loop & Microtasks",
            explanation:
              "Synchronous `C` runs first, then microtask `A` (`Promise.then`), and finally macrotask `B` (`setTimeout`).",
          },
          {
            id: "q2",
            type: "conceptual",
            prompt:
              "Which Promise combinator resolves as soon as the FIRST input promise fulfills, and only rejects with an AggregateError if ALL input promises reject?",
            options: [
              "Promise.all",
              "Promise.race",
              "Promise.any",
              "Promise.allSettled",
            ],
            correctIndex: 2,
            topic: "Promises",
            explanation:
              "`Promise.any` resolves with the first fulfilled promise and ignores rejections unless every single input promise rejects.",
          },
        ],
      },
    },
    {
      chapterId: "fe-ch-4",
      number: 4,
      title: "Chapter 4 — DOM",
      estimatedMinutes: 35,
      summary:
        "Master the DOM tree, `querySelector` vs live collections, event capturing vs bubbling, event delegation, batched DOM manipulation (`DocumentFragment`), and Constraint Validation API.",
      revisionSummary: [
        "DOM Events travel in 3 phases: Capturing (`window` down to target) -> Target -> Bubbling (target up to `window`).",
        "Event Delegation attaches a single listener to a parent container and uses `event.target.closest(selector)` to handle clicks on thousands of dynamic child items.",
      ],
      topics: [
        {
          topicId: "fe-ch4-t1",
          title:
            "DOM Tree, Event Bubbling, Event Delegation, Manipulation & Form Validation",
          definition:
            "The Document Object Model (DOM) is the browser's live in-memory tree representation of HTML elements exposed to JavaScript.",
          intuition:
            "Attaching 5,000 individual `click` listeners to 5,000 `<li>` items wastes memory and breaks when new `<li>` elements are appended dynamically. Attaching 1 listener on the `<ul>` handles all present and future children via Event Bubbling.",
          explanation:
            "Use `e.stopPropagation()` to stop bubbling to ancestor elements, and `e.preventDefault()` to cancel default browser behavior (like form submission or link navigation). When inserting many nodes in vanilla JS, append them to a `DocumentFragment` first to trigger only a single layout reflow.",
          codeLanguage: "javascript",
          codeExample: `// Event Delegation on a dynamic list
const listContainer = document.querySelector("#todo-list");

listContainer?.addEventListener("click", (event) => {
  const deleteBtn = event.target.closest("button[data-action='delete']");
  if (!deleteBtn || !listContainer.contains(deleteBtn)) return;

  const itemRow = deleteBtn.closest("li[data-id]");
  const itemId = itemRow?.dataset.id;
  if (itemId) {
    itemRow.remove();
  }
});`,
          timeComplexity: "O(1) single delegated listener regardless of list size N",
          spaceComplexity: "O(1) listener registration",
          commonMistakes: [
            "Checking `event.target.tagName === 'BUTTON'` directly instead of `event.target.closest('button')`, which fails when the user clicks an `<svg>` or `<span>` icon inside the button.",
          ],
          interviewQuestions: [
            {
              question:
                "What is the difference between `event.target` and `event.currentTarget`?",
              answer:
                "`event.target` is the deepest element that actually originated the event (e.g., the `<span>` icon clicked), whereas `event.currentTarget` is the element to which the event listener is attached (e.g., the parent `<ul>`).",
            },
          ],
          practiceProblems: [
            {
              title: "MDN Event Delegation & Bubbling Guide",
              difficulty: "Easy",
              url: "https://developer.mozilla.org/en-US/docs/Learn/JavaScript/Building_blocks/Events#event_delegation",
              platform: "MDN",
            },
          ],
        },
      ],
    },
    {
      chapterId: "fe-ch-5",
      number: 5,
      title: "Chapter 5 — Browser Fundamentals",
      estimatedMinutes: 40,
      summary:
        "Master the Critical Rendering Path (DOM + CSSOM -> Render Tree -> Layout -> Paint -> Composite), LocalStorage vs SessionStorage vs Cookies, CORS preflight, HTTP caching (`ETag`, `Cache-Control`), and XSS/CSRF security.",
      revisionSummary: [
        "CSS is render-blocking; synchronous `<script>` tags without `defer`/`async` are parser-blocking.",
        "Store sensitive session/refresh tokens in `HttpOnly; Secure; SameSite=Strict` cookies so injected XSS scripts cannot read them via `document.cookie` or `localStorage`.",
      ],
      topics: [
        {
          topicId: "fe-ch5-t1",
          title:
            "Critical Rendering Path, Web Storage vs Cookies, CORS, HTTP Caching & Browser Security",
          definition:
            "Browser engines (Blink/WebKit/Gecko) parse HTML and CSS into pixels while enforcing the Same-Origin Policy (`scheme + host + port`).",
          intuition:
            "CORS is a browser security enforcement, not a server-to-server firewall. When frontend `https://app.prepzo.ai` calls `https://api.prepzo.ai` with `Authorization` or `Content-Type: application/json`, the browser sends an `OPTIONS` preflight request to verify `Access-Control-Allow-Origin` and `Access-Control-Allow-Headers`.",
          explanation:
            "1. Web Storage: `localStorage` (~5MB, persists across browser restarts, synchronous, readable by JS), `sessionStorage` (~5MB, scoped to a single tab session), `Cookies` (~4KB, sent automatically with matching HTTP requests, supports `HttpOnly`).\n2. HTTP Caching: `Cache-Control: max-age=31536000, immutable` for hashed static assets (`index-B8Ph.js`); `Cache-Control: no-cache` + `ETag` / `If-None-Match` (`304 Not Modified`) for HTML shell.",
          codeLanguage: "javascript",
          codeExample: `// Safe JSON wrapper for localStorage with quota & SSR guards
export const storage = {
  get(key, fallback = null) {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  },
};`,
          timeComplexity: "O(1) local cache hit with Cache-Control immutable",
          spaceComplexity: "5MB origin quota for localStorage/sessionStorage",
          commonMistakes: [
            "Setting `Access-Control-Allow-Origin: *` together with `Access-Control-Allow-Credentials: true`, which browsers strictly reject (must echo the explicit origin).",
          ],
          interviewQuestions: [
            {
              question:
                "What is the difference between `Cache-Control: no-cache` and `Cache-Control: no-store`?",
              answer:
                "`no-cache` allows the browser to store the response in cache, but requires it to revalidate with the origin server (`If-None-Match` / `ETag`) before using it. `no-store` forbids the browser and any intermediate CDN from storing the response on disk or in memory at all.",
            },
          ],
          practiceProblems: [
            {
              title: "MDN Cross-Origin Resource Sharing (CORS) Reference",
              difficulty: "Medium",
              url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS",
              platform: "MDN",
            },
          ],
        },
      ],
    },
    {
      chapterId: "fe-ch-6",
      number: 6,
      title: "Chapter 6 — React",
      estimatedMinutes: 55,
      summary:
        "Master functional components, props vs state, React Fiber reconciliation, Hooks (`useState`, `useEffect`, `useMemo`, `useCallback`, `useRef`), Context API, React Router, controlled forms, and state management.",
      revisionSummary: [
        "Never mutate React state in place (`arr.push(x)`); always return a new reference (`setArr(prev => [...prev, x])`) because React uses `Object.is` shallow comparison to detect state changes.",
        "Always return a cleanup function from `useEffect` (`abortController.abort()`, `clearInterval`, `removeEventListener`) to prevent memory leaks and stale race conditions.",
      ],
      topics: [
        {
          topicId: "fe-ch6-t1",
          title:
            "Components, Props & State, Hooks (useEffect, useMemo, useCallback), Context & Controlled Forms",
          definition:
            "React is a declarative UI library that models views as a pure function of state (`UI = f(state)`) and reconciles Virtual DOM fiber trees efficiently.",
          intuition:
            "When `state` updates, React re-executes the component function, diffs the new element tree against the previous Fiber tree using element types and `key` props, and commits only the minimal DOM mutations.",
          explanation:
            "1. Keys in lists: Never use array `index` as `key` if list items can be reordered, inserted, or deleted — React will reuse the wrong component state/DOM input.\n2. `useEffect` Race Conditions: Use `AbortController` when fetching data on prop/query changes so a slow earlier request never overwrites a fast newer request.\n3. `useMemo` vs `useCallback`: `useMemo(() => compute(a), [a])` caches a computed value; `useCallback(fn, [deps])` caches a function reference for `React.memo` children or effect dependencies.",
          codeLanguage: "jsx",
          codeExample: `import { useState, useEffect } from "react";

export function useDebouncedFetch(url, delayMs = 300) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) throw new Error(\`HTTP \${res.status}\`);
        const json = await res.json();
        setData(json);
      } catch (err) {
        if (err.name !== "AbortError") setError(err.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, delayMs);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [url, delayMs]);

  return { data, loading, error };
}`,
          timeComplexity: "O(N) heuristic Fiber reconciliation with stable keys",
          spaceComplexity: "Double-buffered Fiber tree (`current` and `workInProgress`)",
          commonMistakes: [
            "Calling `setCount(count + 1)` multiple times in the same handler or inside a stale closure instead of using the functional updater `setCount(prev => prev + 1)`.",
            "Putting an entire big app state object into a single React Context without splitting or memoizing, causing every consumer component to re-render on any field change.",
          ],
          interviewQuestions: [
            {
              question:
                "Why are React Hooks forbidden inside `if` statements or loops?",
              answer:
                "React tracks Hook state in an internal linked list indexed by the exact call order on each render. Conditional hook calls shift the indices on subsequent renders, corrupting which state belongs to which hook.",
            },
          ],
          practiceProblems: [
            {
              title: "React Official Docs — You Might Not Need an Effect",
              difficulty: "Medium",
              url: "https://react.dev/learn/you-might-not-need-an-effect",
              platform: "React Docs",
            },
          ],
        },
      ],
    },
    {
      chapterId: "fe-ch-7",
      number: 7,
      title: "Chapter 7 — Frontend Performance",
      estimatedMinutes: 35,
      summary:
        "Master route/component code splitting (`React.lazy` + `Suspense`), list virtualization (windowing), memoization, responsive image optimization (`srcset`, `AVIF/WebP`, `loading='lazy'`), bundle tree-shaking, and Core Web Vitals (LCP, INP, CLS).",
      revisionSummary: [
        "Core Web Vitals targets: Largest Contentful Paint (LCP) <= 2.5s, Interaction to Next Paint (INP) <= 200ms, Cumulative Layout Shift (CLS) <= 0.1.",
        "List Virtualization renders only the ~15 rows visible in the viewport instead of mounting 10,000 DOM nodes.",
      ],
      topics: [
        {
          topicId: "fe-ch7-t1",
          title:
            "Lazy Loading, Code Splitting, Virtualization, Image Optimization & Core Web Vitals",
          definition:
            "Frontend performance engineering minimizes network bytes, main-thread blocking time, DOM node count, and visual layout shifts.",
          intuition:
            "Mounting 10,000 table rows creates 50,000+ DOM nodes, freezing initial render and scrolling. Windowing/Virtualization computes `startIndex = Math.floor(scrollTop / rowHeight)` and renders only the visible slice plus a small overscan buffer.",
          explanation:
            "1. LCP (<2.5s): Preload hero image (`fetchpriority='high'`), inline critical CSS, use CDN.\n2. INP (<200ms): Break up long tasks (>50ms), debounce expensive filters, use `startTransition` for non-urgent React state updates.\n3. CLS (<0.1): Always set explicit `width` and `height` (or `aspect-ratio`) on `<img>` and `<video>` tags and reserve space for async banners.",
          codeLanguage: "jsx",
          codeExample: `import { useState } from "react";

// Lightweight Fixed-Height Virtualized List
export function VirtualList({ items, rowHeight = 40, viewportHeight = 320, renderRow }) {
  const [scrollTop, setScrollTop] = useState(0);
  const totalHeight = items.length * rowHeight;
  const startIndex = Math.max(0, Math.floor(scrollTop / rowHeight) - 2);
  const visibleCount = Math.ceil(viewportHeight / rowHeight) + 4;
  const endIndex = Math.min(items.length, startIndex + visibleCount);
  const visibleItems = items.slice(startIndex, endIndex);

  return (
    <div
      style={{ height: viewportHeight, overflowY: "auto", position: "relative" }}
      onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
    >
      <div style={{ height: totalHeight, position: "relative" }}>
        {visibleItems.map((item, idx) => {
          const actualIndex = startIndex + idx;
          return (
            <div
              key={item.id ?? actualIndex}
              style={{
                position: "absolute",
                top: actualIndex * rowHeight,
                left: 0,
                right: 0,
                height: rowHeight,
              }}
            >
              {renderRow(item, actualIndex)}
            </div>
          );
        })}
      </div>
    </div>
  );
}`,
          timeComplexity: "O(visibleRows) DOM render cost regardless of 100,000 total items",
          spaceComplexity: "O(visibleRows) live DOM nodes",
          commonMistakes: [
            "Applying `loading='lazy'` to the above-the-fold LCP hero image, which delays its fetch until layout completes and hurts LCP.",
          ],
          interviewQuestions: [
            {
              question:
                "How do you fix a poor Cumulative Layout Shift (CLS) score on a media-heavy page?",
              answer:
                "Specify `width` and `height` attributes (or CSS `aspect-ratio`) on all images and videos so the browser reserves the exact box before the asset downloads, and use `font-display: optional` or size-adjusted fallback fonts.",
            },
          ],
          practiceProblems: [
            {
              title: "web.dev — Optimize Largest Contentful Paint (LCP)",
              difficulty: "Medium",
              url: "https://web.dev/articles/optimize-lcp",
              platform: "web.dev",
            },
          ],
        },
      ],
    },
    {
      chapterId: "fe-ch-8",
      number: 8,
      title: "Chapter 8 — Frontend Machine Coding",
      estimatedMinutes: 85,
      summary:
        "Complete architecture and React patterns for all 11 classic Frontend Machine Coding rounds: Todo Application, Searchable Dropdown, Accessible Modal, Accordion, Tabs, Pagination, Infinite Scroll, Form Validation, Debounced Search, Shopping Cart, and Kanban Board.",
      revisionSummary: [
        "In a 45–60 minute Machine Coding round, prioritize: (1) Clean state model with immutable updates, (2) Keyboard accessibility (`Escape`, `ArrowUp/Down`, `Tab` trap), (3) Edge cases (empty, loading, error), and (4) Clean modular components.",
      ],
      topics: [
        {
          topicId: "fe-ch8-t1",
          title:
            "Exercises 1–6: Todo App, Searchable Dropdown, Modal, Accordion, Tabs & Pagination",
          definition:
            "Core interactive UI primitives testing controlled state, keyboard navigation (ARIA Authoring Practices), focus management, and derived filtering.",
          intuition:
            "Store only minimal source-of-truth state (e.g., `activeTabId`, `openAccordionIds`, `currentPage`, `searchQuery`) and derive filtered/sliced views during render instead of duplicating state in `useEffect`.",
          explanation:
            "1. Todo App: CRUD with stable IDs (`crypto.randomUUID()`), filter (`all | active | completed`), and `localStorage` persistence.\n2. Searchable Dropdown (Combobox): Input filter + `activeIndex` keyboard navigation (`ArrowDown`, `ArrowUp`, `Enter`, `Escape`) + click-outside listener.\n3. Modal: `role='dialog'`, `aria-modal='true'`, `Escape` key handler, backdrop click close, and focus restoration on unmount.\n4. Accordion & Tabs: Single-open or multi-open Set of IDs with `aria-expanded` and `aria-controls`.\n5. Pagination: Compute `totalPages = Math.ceil(total / pageSize)` and disable Prev/Next at bounds.",
          codeLanguage: "jsx",
          codeExample: `import { useState, useEffect, useRef } from "react";

// Accessible Modal + Searchable Dropdown Machine Coding Reference
export function AccessibleModal({ isOpen, onClose, title, children }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    const prevFocus = document.activeElement;
    dialogRef.current?.focus();

    function handleKeyDown(e) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      prevFocus?.focus?.();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <h2>{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close modal">✕</button>
        </header>
        <div>{children}</div>
      </div>
    </div>
  );
}`,
          timeComplexity: "O(N) client filter for Searchable Dropdown; O(1) page slice",
          spaceComplexity: "O(N) items in state",
          commonMistakes: [
            "Forgetting `e.stopPropagation()` on the inner modal card, causing clicks inside the modal to bubble to the backdrop and close the modal.",
          ],
          interviewQuestions: [
            {
              question:
                "What accessibility attributes and keyboard behaviors are expected when machine-coding a Modal component?",
              answer:
                "`role='dialog'`, `aria-modal='true'`, `aria-labelledby` pointing to the modal heading, moving focus into the modal on open, trapping `Tab` / `Shift+Tab` inside the modal, closing on `Escape`, and returning focus to the trigger button on close.",
            },
          ],
          practiceProblems: [
            {
              title: "W3C WAI-ARIA Authoring Practices — Dialog (Modal) Pattern",
              difficulty: "Medium",
              url: "https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/",
              platform: "W3C WAI",
            },
          ],
        },
        {
          topicId: "fe-ch8-t2",
          title:
            "Exercises 7–11: Infinite Scroll, Form Validation, Debounced Search, Shopping Cart & Kanban Board",
          definition:
            "Advanced machine-coding exercises testing `IntersectionObserver`, async race cancellation, normalized entity state, and drag-and-drop column transitions.",
          intuition:
            "For Infinite Scroll, prefer `IntersectionObserver` on a bottom sentinel `<div>` over a window `scroll` listener because `IntersectionObserver` runs off the main thread without firing on every scrolled pixel.",
          explanation:
            "7. Infinite Scroll: Observe sentinel element at list bottom; guard with `!loading && hasMore`.\n8. Form Validation: Track `values`, `touched`, and pure `validate(values)` errors; validate on blur and submit.\n9. Debounced Search: 300ms debounce + `AbortController` + LRU/Map response cache.\n10. Shopping Cart: Store `{ [productId]: { product, quantity } }`; compute subtotal, tax, and discount as derived values.\n11. Kanban Board: Normalize tasks by ID (`tasksById`) and column order (`columns: { todo: [id1], inProgress: [id2], done: [] }`) so moving a card between columns is an O(1) ID transfer.",
          codeLanguage: "jsx",
          codeExample: `import { useEffect, useRef, useState } from "react";

// Infinite Scroll Sentinel Hook using IntersectionObserver
export function useInfiniteScroll(loadMore, hasMore, isLoading) {
  const sentinelRef = useRef(null);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore || isLoading) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMore();
        }
      },
      { rootMargin: "160px" }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [loadMore, hasMore, isLoading]);

  return sentinelRef;
}

// Normalized Kanban State Reducer Move Helper
export function moveKanbanCard(columns, sourceCol, destCol, cardId, destIndex) {
  const sourceIds = columns[sourceCol].filter((id) => id !== cardId);
  const destIds = sourceCol === destCol ? [...sourceIds] : [...columns[destCol]];
  destIds.splice(destIndex, 0, cardId);
  return {
    ...columns,
    [sourceCol]: sourceIds,
    [destCol]: destIds,
  };
}`,
          timeComplexity: "O(1) IntersectionObserver trigger; O(K) column ID splice in Kanban",
          spaceComplexity: "Normalized O(N) task dictionary",
          commonMistakes: [
            "Storing floating-point prices in dollars (`0.1 + 0.2 === 0.30000000000000004`) in a Shopping Cart instead of integer cents (`Math.round(price * 100)`).",
          ],
          interviewQuestions: [
            {
              question:
                "Why is `IntersectionObserver` superior to `window.addEventListener('scroll', ...)` for Infinite Scroll?",
              answer:
                "Scroll listeners fire on the main thread on every frame and reading `getBoundingClientRect()` inside them forces synchronous layout reflows (scroll jank). `IntersectionObserver` is browser-managed asynchronously and only invokes your callback when the threshold is crossed.",
            },
          ],
          practiceProblems: [
            {
              title: "MDN Intersection Observer API Documentation",
              difficulty: "Medium",
              url: "https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API",
              platform: "MDN",
            },
          ],
        },
      ],
    },
  ],
  questionBank: [
    {
      questionId: "fe-qb-1",
      difficulty: "Beginner",
      topic: "JavaScript Closures & Scope",
      question:
        "Explain what a Closure is in JavaScript and provide a practical use case such as `debounce` or data encapsulation.",
      expectedConcepts: ["Lexical Scope", "Outer Function Environment", "Memory Retention", "Debounce / Encapsulation"],
      explanation:
        "A closure allows an inner function to remember and access variables from its outer lexical scope even after the outer function has finished executing.",
      sampleAnswer:
        "A closure is formed when an inner function references variables from its enclosing function's scope. Because the inner function maintains a reference to that lexical environment, those variables are not garbage-collected when the outer function returns. For example, in `debounce(fn, delay)`, the returned wrapper function closes over `let timerId` to clear and reset the timeout across calls.",
      followUpQuestions: [
        "How can closures accidentally cause memory leaks in long-lived single-page applications?",
      ],
    },
    {
      questionId: "fe-qb-2",
      difficulty: "Intermediate",
      topic: "React Lifecycle & Hooks",
      question:
        "How do you prevent race conditions when fetching data inside `useEffect` as a user types or switches tabs?",
      expectedConcepts: ["AbortController", "Cleanup Function", "Stale Closure", "Dependency Array"],
      explanation:
        "Without cancellation, a slow response for an earlier query can resolve after a faster response for a newer query, overwriting UI state with stale data.",
      sampleAnswer:
        "Create an `AbortController` inside `useEffect`, pass `controller.signal` to `fetch()`, and return a cleanup function `() => controller.abort()`. When dependencies change or the component unmounts, React runs the cleanup function first, aborting the in-flight request and ignoring `AbortError` in the catch block.",
      followUpQuestions: [
        "How do you combine debouncing and `AbortController` in a live search input?",
      ],
    },
    {
      questionId: "fe-qb-3",
      difficulty: "Advanced",
      topic: "Frontend Performance & Rendering",
      question:
        "Walk through the browser's Critical Rendering Path and explain why animating `transform` and `opacity` achieves 60fps while animating `top` or `width` causes jank.",
      expectedConcepts: ["DOM", "CSSOM", "Render Tree", "Layout / Reflow", "Paint", "Compositor Thread"],
      explanation:
        "Modifying geometry properties (`width`, `height`, `top`, `left`) invalidates Layout (Reflow) and Paint on the main thread, whereas `transform` and `opacity` are handled directly on the GPU compositor thread.",
      sampleAnswer:
        "The browser parses HTML into the DOM and CSS into the CSSOM, combines them into the Render Tree, computes geometry in Layout (Reflow), rasterizes pixels in Paint, and composites layers on the GPU. Animating `width` or `top` triggers Layout + Paint + Composite on every frame on the main thread. Animating `transform` and `opacity` skips Layout and Paint entirely, executing on the compositor thread.",
      followUpQuestions: [
        "Why is applying `will-change: transform` to every element on a page an anti-pattern?",
      ],
    },
  ],
};
