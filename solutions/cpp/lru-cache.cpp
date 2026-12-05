// A list ordered from most to least recent, and a map from key to its place in the list.
class LRUCache {
    int capacity;
    list<pair<int, int>> order;
    unordered_map<int, list<pair<int, int>>::iterator> items;

public:
    LRUCache(int capacity) : capacity(capacity) {}

    int get(int key) {
        auto it = items.find(key);
        if (it == items.end()) return -1;
        order.splice(order.begin(), order, it->second);
        return it->second->second;
    }

    void put(int key, int value) {
        if (auto it = items.find(key); it != items.end()) {
            it->second->second = value;
            order.splice(order.begin(), order, it->second);
            return;
        }
        order.emplace_front(key, value);
        items[key] = order.begin();
        if ((int)order.size() > capacity) {
            items.erase(order.back().first);
            order.pop_back();
        }
    }
};
