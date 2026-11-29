"""
Prepzo Isolated Python DSA Test Execution Worker
Executes candidate code against test cases in an isolated subprocess.
Outputs JSON results to stdout.
"""

import sys
import io
import ast
import json
import time
import math
import re
import inspect
import string
import random
import copy
import operator
import collections
from collections import defaultdict, deque, Counter, OrderedDict
import heapq
from heapq import heappush, heappop, heapify, heappushpop, heapreplace
import bisect
from bisect import bisect_left, bisect_right, bisect, insort_left, insort_right, insort
import itertools
from itertools import chain, combinations, permutations, product, accumulate, groupby
try:
    from itertools import pairwise
except ImportError:
    def pairwise(iterable):
        a, b = itertools.tee(iterable)
        next(b, None)
        return zip(a, b)
import functools
from functools import cache, lru_cache, reduce, cmp_to_key
from typing import List, Dict, Tuple, Set, Optional, Union, Any

class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next
    def __eq__(self, other):
        if not isinstance(other, ListNode):
            return False
        return self.val == other.val and self.next == other.next
    def __repr__(self):
        vals = []
        curr = self
        visited = set()
        while curr and id(curr) not in visited:
            visited.add(id(curr))
            vals.append(str(curr.val))
            curr = curr.next
        return "[" + ",".join(vals) + "]"

class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right
    def __eq__(self, other):
        if not isinstance(other, TreeNode):
            return False
        return self.val == other.val and self.left == other.left and self.right == other.right
    def __repr__(self):
        return f"TreeNode({self.val})"

def list_to_linked_list(arr):
    if not arr:
        return None
    head = ListNode(arr[0])
    curr = head
    for v in arr[1:]:
        curr.next = ListNode(v)
        curr = curr.next
    return head

def linked_list_to_list(head):
    res = []
    curr = head
    visited = set()
    while curr and id(curr) not in visited:
        visited.add(id(curr))
        res.append(curr.val)
        curr = curr.next
    return res

def list_to_tree(arr):
    if not arr:
        return None
    nodes = [TreeNode(v) if v is not None else None for v in arr]
    kids = nodes[::-1]
    root = kids.pop()
    for node in nodes:
        if node:
            if kids:
                node.left = kids.pop()
            if kids:
                node.right = kids.pop()
    return root

def tree_to_list(root):
    if not root:
        return []
    res = []
    q = deque([root])
    while q:
        node = q.popleft()
        if node:
            res.append(node.val)
            q.append(node.left)
            q.append(node.right)
        else:
            res.append(None)
    while res and res[-1] is None:
        res.pop()
    return res

def normalize_val(val):
    if isinstance(val, ListNode):
        return linked_list_to_list(val)
    if isinstance(val, TreeNode):
        return tree_to_list(val)
    if isinstance(val, tuple):
        return list(val)
    if isinstance(val, set):
        return sorted(list(val))
    return val

def _normalize_json_literals_for_python(expr):
    """Safely converts bare JSON literals (null/true/false) outside strings to Python (None/True/False)."""
    out = []
    in_double = False
    in_single = False
    escaped = False
    i = 0
    n = len(expr)
    while i < n:
        ch = expr[i]
        if escaped:
            out.append(ch)
            escaped = False
            i += 1
            continue
        if ch == "\\" and (in_double or in_single):
            out.append(ch)
            escaped = True
            i += 1
            continue
        if ch == '"' and not in_single:
            in_double = not in_double
            out.append(ch)
            i += 1
            continue
        if ch == "'" and not in_double:
            in_single = not in_single
            out.append(ch)
            i += 1
            continue
        if not in_double and not in_single:
            prev_ch = expr[i - 1] if i > 0 else ""
            if expr.startswith("null", i) and not (prev_ch.isalnum() or prev_ch == "_") and not ((i + 4 < n) and (expr[i + 4].isalnum() or expr[i + 4] == "_")):
                out.append("None")
                i += 4
                continue
            if expr.startswith("true", i) and not (prev_ch.isalnum() or prev_ch == "_") and not ((i + 4 < n) and (expr[i + 4].isalnum() or expr[i + 4] == "_")):
                out.append("True")
                i += 4
                continue
            if expr.startswith("false", i) and not (prev_ch.isalnum() or prev_ch == "_") and not ((i + 5 < n) and (expr[i + 5].isalnum() or expr[i + 5] == "_")):
                out.append("False")
                i += 5
                continue
        out.append(ch)
        i += 1
    return "".join(out)

def safe_parse_literal(raw_expr):
    """
    Safely parses a dataset value WITHOUT unrestricted eval().
    Supports JSON, Python literals via ast.literal_eval, and tree_node([...]) / list_node([...]) wrappers.
    """
    s = (raw_expr or "").strip()
    if not s:
        return ""

    # Unwrap safe tree_node(...) or list_node(...) expressions
    m_wrap = re.match(r"^\s*(tree_node|list_node)\s*\((.*)\)\s*$", s, re.DOTALL)
    if m_wrap:
        inner = safe_parse_literal(m_wrap.group(2))
        if isinstance(inner, list):
            return list_to_tree(inner) if m_wrap.group(1) == "tree_node" else list_to_linked_list(inner)
        return inner

    # 1. Try JSON first (fast & handles null/true/false natively)
    try:
        return json.loads(s)
    except Exception:
        pass

    # 2. Try ast.literal_eval after safe JSON-to-Python literal normalization
    try:
        py_expr = _normalize_json_literals_for_python(s)
        return ast.literal_eval(py_expr)
    except Exception:
        pass

    return s

def split_top_level_args(text):
    """Splits a string on top-level commas or newlines outside brackets/quotes."""
    parts = []
    buf = []
    depth = 0
    in_double = False
    in_single = False
    escaped = False
    for ch in text:
        if escaped:
            buf.append(ch)
            escaped = False
            continue
        if ch == "\\" and (in_double or in_single):
            buf.append(ch)
            escaped = True
            continue
        if ch == '"' and not in_single:
            in_double = not in_double
            buf.append(ch)
            continue
        if ch == "'" and not in_double:
            in_single = not in_single
            buf.append(ch)
            continue
        if not in_double and not in_single:
            if ch in "[({":
                depth += 1
            elif ch in "])}":
                depth = max(0, depth - 1)
            if ch in (",\n") and depth == 0:
                seg = "".join(buf).strip()
                if seg:
                    parts.append(seg)
                buf = []
                continue
        buf.append(ch)
    tail = "".join(buf).strip()
    if tail:
        parts.append(tail)
    return parts

def parse_test_case_arguments(input_str, ns):
    """
    Safely parses input string into candidate function arguments WITHOUT unrestricted eval/exec.
    Supports:
      - Pipe-delimited inputs: '[2, 7, 11, 15]|||9'
      - Named variable assignments: 'nums = [2,7,11,15], target = 9' or multi-line
      - JSON / Python literal tuples & arrays with null/true/false
      - tree_node([...]) / list_node([...]) wrappers
      - Auto-converts arrays to ListNode or TreeNode based on variable name
    """
    clean = (input_str or "").strip()
    if not clean:
        return []

    # 0. Pipe delimited inputs
    if "|||" in clean:
        return [safe_parse_literal(p) for p in clean.split("|||")]

    # 1. Named variable assignments (bracket-depth safe!)
    segments = split_top_level_args(clean)
    if segments and all(re.match(r"^[a-zA-Z_][a-zA-Z0-9_]*\s*=", seg) for seg in segments):
        converted = []
        for seg in segments:
            eq_idx = seg.index("=")
            name = seg[:eq_idx].strip()
            val_str = seg[eq_idx + 1:].strip()
            val = safe_parse_literal(val_str)
            if isinstance(val, list) and any(k in name.lower() for k in ["l1", "l2", "list1", "list2", "head", "listnode"]):
                converted.append(list_to_linked_list(val))
            elif isinstance(val, list) and any(k in name.lower() for k in ["root", "tree", "treenode"]):
                converted.append(list_to_tree(val))
            else:
                converted.append(val)
        return converted

    # 2. Multiple top-level positional literals
    if len(segments) > 1:
        return [safe_parse_literal(seg) for seg in segments]

    # 3. Single literal
    return [safe_parse_literal(clean)]

def values_match(actual, expected_str, order_insensitive=False):
    """
    Compares actual return value with expected output string.
    Preserves order-sensitive comparison for arrays/lists by default.
    Only performs order-insensitive comparison when order_insensitive=True.
    """
    norm_actual = normalize_val(actual)
    clean_exp = (expected_str or "").strip()

    # Boolean comparison
    if isinstance(norm_actual, bool):
        if clean_exp.lower() in ("true", "1") and norm_actual is True:
            return True
        if clean_exp.lower() in ("false", "0") and norm_actual is False:
            return True
        return False

    actual_str = json.dumps(norm_actual, separators=(",", ":")) if not isinstance(norm_actual, str) else norm_actual
    # Direct string match
    if str(norm_actual).lower() == clean_exp.lower():
        return True
    if actual_str == clean_exp:
        return True

    # Parse expected as JSON if possible
    try:
        exp_parsed = json.loads(clean_exp)
        if norm_actual == exp_parsed:
            return True
        if order_insensitive and isinstance(norm_actual, list) and isinstance(exp_parsed, list):
            if sorted([str(x) for x in norm_actual]) == sorted([str(x) for x in exp_parsed]):
                return True
    except Exception:
        pass

    # Clean whitespace comparison
    clean_act = re.sub(r"\s+", "", str(norm_actual))
    clean_target = re.sub(r"\s+", "", clean_exp)
    return clean_act.lower() == clean_target.lower()

def run_tests(payload):
    code = payload.get("code", "")
    test_cases = payload.get("testCases", [])
    entry_point = payload.get("entryPoint", "") # function name e.g. 'twoSum'
    order_insensitive = bool(payload.get("orderInsensitive", False))

    base_ns = {
        "__builtins__": __builtins__,
        "List": List,
        "Dict": Dict,
        "Tuple": Tuple,
        "Set": Set,
        "Optional": Optional,
        "Union": Union,
        "Any": Any,
        "ListNode": ListNode,
        "TreeNode": TreeNode,
        "list_to_linked_list": list_to_linked_list,
        "linked_list_to_list": linked_list_to_list,
        "list_to_tree": list_to_tree,
        "tree_to_list": tree_to_list,
        "tree_node": list_to_tree,
        "list_node": list_to_linked_list,
        "collections": collections,
        "defaultdict": defaultdict,
        "deque": deque,
        "Counter": Counter,
        "OrderedDict": OrderedDict,
        "heapq": heapq,
        "heappush": heappush,
        "heappop": heappop,
        "heapify": heapify,
        "bisect": bisect,
        "bisect_left": bisect_left,
        "bisect_right": bisect_right,
        "insort": insort,
        "insort_left": insort_left,
        "insort_right": insort_right,
        "heappushpop": heappushpop,
        "heapreplace": heapreplace,
        "math": math,
        "inf": math.inf,
        "gcd": math.gcd,
        "lcm": getattr(math, "lcm", lambda a, b: abs(a * b) // math.gcd(a, b) if a and b else 0),
        "sqrt": math.sqrt,
        "isqrt": math.isqrt,
        "ceil": math.ceil,
        "floor": math.floor,
        "comb": math.comb,
        "perm": math.perm,
        "factorial": math.factorial,
        "log": math.log,
        "log2": math.log2,
        "log10": math.log10,
        "re": re,
        "string": string,
        "random": random,
        "copy": copy,
        "deepcopy": copy.deepcopy,
        "operator": operator,
        "itertools": itertools,
        "chain": itertools.chain,
        "accumulate": itertools.accumulate,
        "combinations": itertools.combinations,
        "permutations": itertools.permutations,
        "product": itertools.product,
        "groupby": itertools.groupby,
        "zip_longest": itertools.zip_longest,
        "islice": itertools.islice,
        "pairwise": pairwise,
        "functools": functools,
        "cache": cache,
        "lru_cache": lru_cache,
        "reduce": reduce,
        "cmp_to_key": cmp_to_key,
    }

    builtin_keys = set(base_ns.keys())
    real_stdout = sys.stdout

    # 1. Compile and load user code with stdout redirected so print() cannot corrupt JSON output
    try:
        sys.stdout = io.StringIO()
        compiled_user_code = compile(code, "<candidate_code>", "exec")
        exec(compiled_user_code, base_ns)
    except Exception as ce:
        return {
            "success": False,
            "compilationError": f"{type(ce).__name__}: {str(ce)}",
            "executionStatus": "Compilation Error",
            "allPassed": False,
            "totalTestCases": len(test_cases),
            "passedTestCases": 0,
            "failedTestCases": len(test_cases),
            "results": [],
        }
    finally:
        sys.stdout = real_stdout

    # 2. Check for stateful class-design multi-method execution (e.g., LRUCache, MinStack, Trie)
    def parse_stateful_invocation(raw_in, ns):
        txt = (raw_in or "").strip()
        if not txt:
            return None
        lines = [ln.strip() for ln in txt.splitlines() if ln.strip()]
        if len(lines) >= 2 and lines[0].startswith("[") and lines[1].startswith("["):
            try:
                ops = json.loads(lines[0])
                args_list = json.loads(lines[1])
                if isinstance(ops, list) and isinstance(args_list, list) and ops and isinstance(ops[0], str):
                    return ops, args_list
            except Exception:
                pass
        # Also support single-line '["LRUCache", ...], [[2], ...]' or 'operations = [...], args = [...]'
        try:
            parsed_args = parse_test_case_arguments(txt, dict(ns))
            if (
                len(parsed_args) == 2
                and isinstance(parsed_args[0], list)
                and isinstance(parsed_args[1], list)
                and parsed_args[0]
                and all(isinstance(op, str) for op in parsed_args[0])
                and len(parsed_args[0]) == len(parsed_args[1])
            ):
                return parsed_args[0], parsed_args[1]
        except Exception:
            pass
        return None

    user_classes = {
        k: v
        for k, v in base_ns.items()
        if isinstance(v, type) and k not in builtin_keys and k not in ("Solution", "ListNode", "TreeNode")
    }
    first_stateful = parse_stateful_invocation(test_cases[0].get("input", ""), base_ns) if test_cases else None
    is_stateful_mode = bool(first_stateful and first_stateful[0][0] in user_classes)

    # 2b. Determine callable candidate function (for standard single-method Solution)
    callable_fn = None
    if is_stateful_mode:
        def run_stateful_case(ops, args_list):
            cls_name = ops[0]
            if cls_name not in user_classes:
                raise NameError(f"Stateful class '{cls_name}' not found")
            cls = user_classes[cls_name]
            ctor_args = args_list[0] if isinstance(args_list[0], list) else []
            instance = cls(*ctor_args)
            outputs = [None]
            for op, op_args in zip(ops[1:], args_list[1:]):
                method = getattr(instance, op)
                call_args = op_args if isinstance(op_args, list) else []
                res = method(*call_args)
                outputs.append(normalize_val(res))
            return outputs
        callable_fn = run_stateful_case
    elif "Solution" in base_ns and isinstance(base_ns["Solution"], type):
        try:
            sys.stdout = io.StringIO()
            sol_instance = base_ns["Solution"]()
            if entry_point and hasattr(sol_instance, entry_point):
                callable_fn = getattr(sol_instance, entry_point)
            else:
                # Find first user method
                methods = [m for m in dir(sol_instance) if not m.startswith("_")]
                if methods:
                    callable_fn = getattr(sol_instance, methods[0])
        except Exception:
            pass
        finally:
            sys.stdout = real_stdout

    if not callable_fn:
        if entry_point and entry_point in base_ns and callable(base_ns[entry_point]):
            callable_fn = base_ns[entry_point]
        else:
            # Fallback to any callable function defined in candidate code
            user_callables = [
                v for k, v in base_ns.items()
                if callable(v) and k not in builtin_keys and not k.startswith("_")
            ]
            if user_callables:
                callable_fn = user_callables[0]

    if not callable_fn:
        return {
            "success": False,
            "compilationError": f"Could not find function '{entry_point}' or class 'Solution' with an algorithmic method.",
            "executionStatus": "Compilation Error",
            "allPassed": False,
            "totalTestCases": len(test_cases),
            "passedTestCases": 0,
            "failedTestCases": len(test_cases),
            "results": [],
        }

    results = []
    all_passed = True
    had_runtime_error = False

    for idx, tc in enumerate(test_cases):
        tc_id = tc.get("id") or str(idx + 1)
        raw_input = tc.get("input", "")
        expected = str(tc.get("expectedOutput", ""))
        is_hidden = bool(tc.get("isHidden", False))
        tc_order_insensitive = bool(tc.get("orderInsensitive", order_insensitive))

        eval_ns = dict(base_ns)
        if is_stateful_mode:
            stateful_pair = parse_stateful_invocation(raw_input, eval_ns)
            converted_args = list(stateful_pair) if stateful_pair else []
        else:
            converted_args = parse_test_case_arguments(raw_input, eval_ns)
            # Type-annotation-driven TreeNode / ListNode / List[ListNode] conversion & string wrapper unwrapping
            try:
                sig_params = list(inspect.signature(callable_fn).parameters.values())
                for i_arg in range(min(len(converted_args), len(sig_params))):
                    ann = str(sig_params[i_arg].annotation or "")
                    val = converted_args[i_arg]
                    # Unwrap stringified tree_node([...]) / list_node([...]) from upstream datasets
                    if isinstance(val, str):
                        m_wrap = re.match(r"^\s*(tree_node|list_node)\s*\((.*)\)\s*$", val, re.DOTALL)
                        if m_wrap:
                            inner = safe_parse_literal(m_wrap.group(2))
                            if isinstance(inner, list):
                                val = list_to_tree(inner) if m_wrap.group(1) == "tree_node" else list_to_linked_list(inner)
                                converted_args[i_arg] = val
                    is_list_of_listnode = ("List[" in ann or "list[" in ann) and "ListNode" in ann
                    is_list_of_treenode = ("List[" in ann or "list[" in ann) and "TreeNode" in ann
                    if is_list_of_listnode:
                        if isinstance(val, list) and all(isinstance(x, list) or x is None for x in val):
                            converted_args[i_arg] = [list_to_linked_list(x) if isinstance(x, list) else x for x in val]
                    elif "ListNode" in ann and isinstance(val, list):
                        converted_args[i_arg] = list_to_linked_list(val)
                    elif is_list_of_treenode:
                        if isinstance(val, list) and all(isinstance(x, list) or x is None for x in val):
                            converted_args[i_arg] = [list_to_tree(x) if isinstance(x, list) else x for x in val]
                    elif "TreeNode" in ann and isinstance(val, list):
                        converted_args[i_arg] = list_to_tree(val)
            except Exception:
                pass

        t_start = time.perf_counter()
        try:
            sys.stdout = io.StringIO()
            if converted_args:
                actual = callable_fn(*converted_args)
            else:
                actual = callable_fn()
            sys.stdout = real_stdout

            # Support in-place modification contracts (-> None / void) where first arg is mutated in place
            if (
                actual is None
                and not is_stateful_mode
                and converted_args
                and expected.strip().lower() not in ("null", "none", "")
                and isinstance(converted_args[0], (list, ListNode, TreeNode))
            ):
                actual = converted_args[0]

            runtime_ms = round((time.perf_counter() - t_start) * 1000, 2)
            passed = values_match(actual, expected, order_insensitive=tc_order_insensitive)
            if not passed:
                all_passed = False

            norm_act = normalize_val(actual)
            if isinstance(norm_act, bool):
                actual_display = "true" if norm_act else "false"
            elif isinstance(norm_act, (int, float)):
                actual_display = str(norm_act)
            elif isinstance(norm_act, str):
                actual_display = json.dumps(norm_act)
            else:
                actual_display = json.dumps(norm_act, separators=(",", ":"))

            item_result = {
                "id": tc_id,
                "passed": passed,
                "runtimeMs": runtime_ms,
                "isHidden": is_hidden,
                "_rawActualOutput": actual_display,
            }

            if not is_hidden:
                item_result["input"] = raw_input
                item_result["expectedOutput"] = expected
                item_result["actualOutput"] = actual_display
                item_result["explanation"] = tc.get("explanation")
            else:
                if not passed:
                    item_result["error"] = "Wrong Answer"

            results.append(item_result)
        except Exception as e:
            sys.stdout = real_stdout
            runtime_ms = round((time.perf_counter() - t_start) * 1000, 2)
            all_passed = False
            had_runtime_error = True
            item_result = {
                "id": tc_id,
                "passed": False,
                "runtimeMs": runtime_ms,
                "isHidden": is_hidden,
                "error": f"{type(e).__name__}: {str(e)}",
            }
            if not is_hidden:
                item_result["input"] = raw_input
                item_result["expectedOutput"] = expected
                item_result["actualOutput"] = None
            results.append(item_result)

    passed_count = sum(1 for r in results if r["passed"])
    exec_status = "Accepted" if all_passed else ("Runtime Error" if had_runtime_error and passed_count == 0 else "Wrong Answer")

    return {
        "success": True,
        "compilationError": None,
        "executionStatus": exec_status,
        "allPassed": all_passed,
        "totalTestCases": len(test_cases),
        "passedTestCases": passed_count,
        "failedTestCases": sum(1 for r in results if not r["passed"]),
        "results": results,
    }

def main():
    try:
        raw = sys.stdin.read()
        if not raw.strip():
            print(json.dumps({"success": False, "compilationError": "No payload received on stdin"}))
            return
        payload = json.loads(raw)
        out = run_tests(payload)
        print(json.dumps(out))
    except Exception as e:
        print(json.dumps({"success": False, "compilationError": f"Worker Exception: {str(e)}"}))

if __name__ == "__main__":
    main()
