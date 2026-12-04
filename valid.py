#!/env/python
from heapq import heappush, heappop


def is_valid(p: str) -> bool:
    heap = []
    for v in p:
        print(v)
        match v:
            case "[":
                heappush(heap, v)
            case "]":
                if heappop(heap) != "[":
                    return False
            case "(":
                heappush(heap, v)
            case ")":
                if heappop(heap) != "(":
                    return False
    return len(heap) == 0


def top_k_frequent(nums, k):
    h = {}
    for i in range(len(nums)):
        print(i)
        h[nums[i]] += 1
    return h


def is_validd(p: str) -> bool:
    mapping = {"[": "]", "{": "}", "(": ")"}
    stack = []
    for v in p:
        if v in stack:
            if not stack or stack.pop() != p[v]:
                return False
            else:
                stack.append(v)
    return len(stack) == 0


if __name__ == "__main__":
    top_k_frequent(
        [
            1,
            1,
            1,
            1,
            1,
            2,
            3,
            4,
            1,
            1,
        ],
        2,
    )
