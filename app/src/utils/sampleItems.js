// Early versions put these in every new archive. They are not the user's own.
export const samples = [
  { id: '1', title: 'Midnight City Synthesis' },
  { id: '2', title: 'Creative Spike Detected' },
  { id: '3', title: 'Neo-Tokyo Palette' },
  { id: '4', title: '"The interface should feel like a memory, slightly imperfect but profoundly resonant."' },
  { id: '5', title: 'Vibe Check' },
]

export const isSample = item => samples.some(s => s.id === item.id && s.title === item.title)
