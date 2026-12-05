package main

import "container/list"

type entry struct{ key, value int }

// A list ordered from most to least recent, and a map from key to its element in the list.
type LRUCache struct {
	capacity int
	order    *list.List
	items    map[int]*list.Element
}

func Constructor(capacity int) LRUCache {
	return LRUCache{capacity, list.New(), map[int]*list.Element{}}
}

func (this *LRUCache) Get(key int) int {
	e, ok := this.items[key]
	if !ok {
		return -1
	}
	this.order.MoveToFront(e)
	return e.Value.(entry).value
}

func (this *LRUCache) Put(key int, value int) {
	if e, ok := this.items[key]; ok {
		e.Value = entry{key, value}
		this.order.MoveToFront(e)
		return
	}
	this.items[key] = this.order.PushFront(entry{key, value})
	if this.order.Len() > this.capacity {
		last := this.order.Back()
		this.order.Remove(last)
		delete(this.items, last.Value.(entry).key)
	}
}
