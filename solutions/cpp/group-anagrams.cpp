class Solution {
public:
    vector<vector<string>> groupAnagrams(vector<string>& words) {
        unordered_map<string, int> index;
        vector<vector<string>> out;
        for (auto& w : words) {
            string key = w;
            sort(key.begin(), key.end());
            auto [it, fresh] = index.try_emplace(key, (int)out.size());
            if (fresh) out.emplace_back();
            out[it->second].push_back(w);
        }
        return out;
    }
};
