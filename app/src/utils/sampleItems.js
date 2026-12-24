import { items as samples } from '../data/items.js'

// The starter memories are not the user's own.
export const isSample = item => samples.some(s => s.id === item.id && s.title === item.title)
