import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight } from 'lucide-react'
import { allLessons, modules } from '../data/course'
import { author } from '../data/author'
import BrandIcon from '../components/BrandIcon'

export default function About() {
  return (
    <main className="page about-page">
      <div className="eyebrow">About</div>
      <h1 className="page-title">Linux you can try, not only read</h1>
      <p className="page-sub">
        Shellstep is a free, hands-on way to learn the Linux command line. It is built and maintained by{' '}
        {author.name}.
      </p>

      <div className="about-grid">
        <section className="about-card">
          <h3>How it works</h3>
          <p>
            Every lesson has two modes. <b>Watch</b> plays a command step by step, so you see it travel from the
            terminal through the shell and the kernel to the filesystem. <b>Try it</b> hands you a working practice
            terminal.
          </p>
          <p>
            Everything runs in your browser against a made-up filesystem, so nothing you type can touch your
            computer. There is no account and no server: your progress and notes stay in your own browser.
          </p>
          <p>
            The course has {modules.length} modules and {allLessons.length} lessons, from your first{' '}
            <code>ls</code> to networking, plus a searchable cheatsheet for each module.
          </p>
          <div className="about-actions">
            <Link to="/learn" className="btn btn-primary">
              Start learning <ArrowRight size={16} />
            </Link>
            <Link to="/cheatsheets" className="btn">
              Cheatsheets
            </Link>
          </div>
        </section>

        <section className="about-card">
          <div className="about-who">
            <span className="about-avatar big" aria-hidden="true">
              {author.initials}
            </span>
            <div>
              <div className="about-eyebrow">Built by</div>
              <div className="about-name big">{author.name}</div>
            </div>
          </div>
          <p>{author.tagline}</p>
          <p>{author.note}</p>
          <div className="about-actions">
            {author.links.map((l) => (
              <a key={l.href} className="btn" href={l.href} target="_blank" rel="noopener noreferrer">
                <BrandIcon name={l.icon} />
                {l.label}
                <ArrowUpRight size={15} />
              </a>
            ))}
          </div>
        </section>
      </div>
    </main>
  )
}
