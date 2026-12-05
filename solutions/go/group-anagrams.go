package main

import "sort"

func groupAnagrams(words []string) [][]string {
	groups := map[string][]string{}
	order := []string{}
	for _, w := range words {
		b := []byte(w)
		sort.Slice(b, func(i, j int) bool { return b[i] < b[j] })
		key := string(b)
		if _, ok := groups[key]; !ok {
			order = append(order, key)
		}
		groups[key] = append(groups[key], w)
	}
	out := [][]string{}
	for _, k := range order {
		out = append(out, groups[k])
	}
	return out
}
