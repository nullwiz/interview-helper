use std::collections::HashMap;

impl Solution {
    pub fn group_anagrams(words: Vec<String>) -> Vec<Vec<String>> {
        let mut groups: HashMap<Vec<char>, Vec<String>> = HashMap::new();
        for w in words {
            let mut key: Vec<char> = w.chars().collect();
            key.sort();
            groups.entry(key).or_default().push(w);
        }
        groups.into_values().collect()
    }
}
