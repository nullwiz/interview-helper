def reverse_list(head)
  prev = nil
  head.next, prev, head = prev, head, head.next while head
  prev
end
