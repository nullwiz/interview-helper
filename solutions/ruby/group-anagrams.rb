def group_anagrams(words)
  words.group_by { |w| w.chars.sort.join }.values
end
