import { useEffect } from 'react'
import { useNavigate, useOutletContext, useSearchParams } from 'react-router-dom'

// Old /add links: open the capture modal over the library (or the editor for /add?id=).
export default function AddRedirect() {
  const navigate = useNavigate()
  const { openCompose } = useOutletContext()
  const [searchParams] = useSearchParams()
  const id = searchParams.get('id')

  useEffect(() => {
    if (!id) openCompose()
    navigate(id ? `/item/${encodeURIComponent(id)}/edit` : '/moodboard', { replace: true })
  }, [id, navigate]) // eslint-disable-line react-hooks/exhaustive-deps -- openCompose is recreated every render

  return null
}
