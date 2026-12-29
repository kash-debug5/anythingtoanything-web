import { Link } from './Link'

const columns: [string, [string, string][]][] = [
  ['Product', [['convert', 'Convert any file'], ['home', 'All tools'], ['workflows', 'Workflows'], ['pricing', 'Pricing'], ['me', 'My ATA']]],
  ['Popular', [['heic-to-jpg', 'HEIC to JPG'], ['mp4-to-mp3', 'MP4 to MP3'], ['merge-pdf', 'Merge PDF'], ['compress-pdf', 'Compress PDF'], ['pdf-to-word', 'PDF to Word']]],
  ['Help', [['help', 'Questions and answers'], ['security', 'How files are handled'], ['about', 'About ATA']]],
  ['Legal', [['privacy', 'Privacy'], ['terms', 'Terms']]],
]

export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap footer-cols">
        {columns.map(([title, links]) => (
          <section key={title}>
            <h2>{title}</h2>
            <ul>
              {links.map(([to, label]) => (
                <li key={to}>
                  <Link to={to}>{label}</Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div className="footer-mark display" aria-hidden="true">
        <span>Anything</span>
        <i>to</i>
        <span>Anything</span>
      </div>
    </footer>
  )
}
