import java.util.*;

class Solution {
    public List<Integer> twoSum(int[] nums, int target) {
        Map<Integer, Integer> seen = new HashMap<>();
        for (int i = 0; i < nums.length; i++) {
            Integer j = seen.get(target - nums[i]);
            if (j != null) return List.of(j, i);
            seen.put(nums[i], i);
        }
        return List.of();
    }
}
