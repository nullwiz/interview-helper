# A Hash remembers insertion order: delete and re-add a key to make it the most recent.
class LRUCache
  def initialize(capacity)
    @capacity = capacity
    @map = {}
  end

  def get(key)
    return -1 unless @map.key?(key)
    @map[key] = @map.delete(key)
  end

  def put(key, value)
    @map.delete(key)
    @map[key] = value
    @map.delete(@map.first[0]) if @map.size > @capacity
  end
end
