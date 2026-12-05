use std::collections::HashMap;

// Each key remembers when it was last used; eviction scans for the oldest. O(capacity) per eviction,
// which is fine here; a linked list plus map makes it O(1).
struct LRUCache {
    capacity: usize,
    clock: u64,
    items: HashMap<i32, (i32, u64)>,
}

impl LRUCache {
    fn new(capacity: i32) -> Self {
        LRUCache { capacity: capacity as usize, clock: 0, items: HashMap::new() }
    }

    fn get(&mut self, key: i32) -> i32 {
        self.clock += 1;
        match self.items.get_mut(&key) {
            Some((value, used)) => { *used = self.clock; *value }
            None => -1,
        }
    }

    fn put(&mut self, key: i32, value: i32) {
        self.clock += 1;
        self.items.insert(key, (value, self.clock));
        if self.items.len() > self.capacity {
            let oldest = *self.items.iter().min_by_key(|(_, (_, used))| *used).unwrap().0;
            self.items.remove(&oldest);
        }
    }
}
