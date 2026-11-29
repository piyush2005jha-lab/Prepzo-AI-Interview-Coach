"""
Prepzo Isolated Python DSA Execution Runner
Executes reference solutions and assertion test harnesses in isolated namespaces.
Enforces strict 1.8s batch deadline using as_completed with timeout.
Reads JSON batch from stdin or file argument, prints JSON results to stdout.
"""

import sys
import os
import json
import concurrent.futures
import collections
from collections import defaultdict, deque, Counter, OrderedDict
import heapq
from heapq import heappush, heappop, heapify, heappushpop, heapreplace
import bisect
from bisect import bisect_left, bisect_right, bisect, insort_left, insort_right, insort
import math
from math import inf, isqrt, gcd, lcm, ceil, floor, sqrt, factorial, log, log2, log10
import re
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
        if other is None:
            return False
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
        return " -> ".join(vals)

class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right
    def __eq__(self, other):
        if other is None:
            return False
        if not isinstance(other, TreeNode):
            return False
        return self.val == other.val and self.left == other.left and self.right == other.right
    def __repr__(self):
        return f"TreeNode({self.val})"

class Node:
    def __init__(self, val=0, neighbors=None, children=None, next=None, random=None, left=None, right=None):
        self.val = val
        self.neighbors = neighbors if neighbors is not None else []
        self.children = children if children is not None else []
        self.next = next
        self.random = random
        self.left = left
        self.right = right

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

def list_node(arr):
    return list_to_linked_list(arr)

def is_same_list(l1, l2):
    while l1 and l2:
        if l1.val != l2.val:
            return False
        l1 = l1.next
        l2 = l2.next
    return l1 is None and l2 is None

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

def tree_node(arr):
    return list_to_tree(arr)

def is_same_tree(p, q):
    if not p and not q:
        return True
    if not p or not q or p.val != q.val:
        return False
    return is_same_tree(p.left, q.left) and is_same_tree(p.right, q.right)

def get_base_namespace():
    return {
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
        "Node": Node,
        "list_to_linked_list": list_to_linked_list,
        "linked_list_to_list": linked_list_to_list,
        "list_node": list_node,
        "is_same_list": is_same_list,
        "list_to_tree": list_to_tree,
        "tree_node": tree_node,
        "is_same_tree": is_same_tree,
        "collections": collections,
        "defaultdict": defaultdict,
        "deque": deque,
        "Counter": Counter,
        "OrderedDict": OrderedDict,
        "heapq": heapq,
        "heappush": heappush,
        "heappop": heappop,
        "heapify": heapify,
        "heappushpop": heappushpop,
        "heapreplace": heapreplace,
        "bisect": bisect,
        "bisect_left": bisect_left,
        "bisect_right": bisect_right,
        "insort": insort,
        "math": math,
        "inf": inf,
        "isqrt": isqrt,
        "gcd": gcd,
        "lcm": lcm,
        "ceil": ceil,
        "floor": floor,
        "sqrt": sqrt,
        "factorial": factorial,
        "log": log,
        "log2": log2,
        "log10": log10,
        "re": re,
        "itertools": itertools,
        "chain": chain,
        "pairwise": pairwise,
        "combinations": combinations,
        "permutations": permutations,
        "product": product,
        "accumulate": accumulate,
        "groupby": groupby,
        "functools": functools,
        "cache": cache,
        "lru_cache": lru_cache,
        "reduce": reduce,
        "cmp_to_key": cmp_to_key,
    }

def run_single(item):
    item_id = item.get("id") or item.get("task_id")
    completion = item.get("completion")
    test_code = item.get("test")
    entry_point = item.get("entry_point")

    if not completion or not test_code or not entry_point:
        return {"passed": False, "error": "Missing completion, test code, or entry_point"}

    ns = get_base_namespace()
    try:
        # 1. Compile and execute completion
        comp_compiled = compile(completion, f"<completion_{item_id}>", "exec")
        exec(comp_compiled, ns)

        # 2. Compile and execute test harness
        test_compiled = compile(test_code, f"<test_{item_id}>", "exec")
        exec(test_compiled, ns)

        # 3. Resolve entry point and execute check
        candidate = eval(entry_point, ns)
        if "check" not in ns:
            return {"passed": False, "error": "No check function defined in test harness"}

        ns["check"](candidate)
        return {"passed": True, "error": None}
    except AssertionError as ae:
        return {"passed": False, "error": f"AssertionError: {str(ae) or 'test expectation mismatch'}"}
    except Exception as e:
        return {"passed": False, "error": f"{type(e).__name__}: {str(e)}"}

def main():
    if len(sys.argv) > 1:
        with open(sys.argv[1], "r", encoding="utf-8") as f:
            data = json.load(f)
    else:
        data = json.load(sys.stdin)

    results = {}
    pool = concurrent.futures.ThreadPoolExecutor(max_workers=8)
    futures = {pool.submit(run_single, item): (item.get("id") or item.get("task_id")) for item in data}

    try:
        for fut in concurrent.futures.as_completed(futures, timeout=1.8):
            item_id = futures[fut]
            try:
                results[item_id] = fut.result()
            except Exception as e:
                results[item_id] = {"passed": False, "error": f"{type(e).__name__}: {str(e)}"}
    except concurrent.futures.TimeoutError:
        pass

    # Any remaining uncompleted future gets marked timed out
    for fut, item_id in futures.items():
        if item_id not in results:
            results[item_id] = {"passed": False, "error": "Execution timed out (1.8s threshold)"}

    print(json.dumps(results))
    sys.stdout.flush()
    pool.shutdown(wait=False, cancel_futures=True)
    os._exit(0)

if __name__ == "__main__":
    main()
