import GithubIcon from './GithubIcon'
import LinkedinIcon from './LinkedinIcon'

// The logo for a link in data/author.js (its `icon` field). Unknown names draw nothing.
const ICONS = { linkedin: LinkedinIcon, github: GithubIcon }

export default function BrandIcon({ name, size = 16 }) {
  const Icon = ICONS[name]
  return Icon ? <Icon size={size} /> : null
}
