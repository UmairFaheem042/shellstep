import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, User } from 'lucide-react'
import { author } from '../data/author'
import BrandIcon from './BrandIcon'

// The round button at the right end of the header. It opens a small card: who built the site,
// a link to their profile and a link to the About page.
export default function BuiltBy() {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false)
    }
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="about-wrap" ref={ref}>
      <button
        className="icon-btn"
        aria-label={`Built by ${author.name}`}
        title={`Built by ${author.name}`}
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((o) => !o)}
      >
        <User size={17} />
      </button>

      {open && (
        <div className="about-pop" role="dialog" aria-label="About the builder">
          <div className="about-who">
            <span className="about-avatar" aria-hidden="true">
              {author.initials}
            </span>
            <div>
              <div className="about-eyebrow">Built by</div>
              <div className="about-name">{author.name}</div>
            </div>
          </div>
          <p className="about-line">{author.tagline}</p>

          {author.links.map((l) => (
            <a key={l.href} className="btn btn-block" href={l.href} target="_blank" rel="noopener noreferrer">
              <BrandIcon name={l.icon} />
              {l.label}
              <ArrowUpRight size={15} />
            </a>
          ))}
          <Link to="/about" className="about-more" onClick={() => setOpen(false)}>
            About this project <ArrowRight size={14} />
          </Link>
        </div>
      )}
    </div>
  )
}
