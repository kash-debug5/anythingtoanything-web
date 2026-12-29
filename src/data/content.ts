/* Text for the information pages. Links are written as [label](page) or [label](https://address).
   The privacy page has to match what the code does: check it whenever storage, network requests,
   analytics or hosting change. */

import { formats } from './formats'
import { tools } from './tools'

const issues = 'https://github.com/kash-debug5/anythingtoanything-web/issues'

export const pricing = {
  lead: 'Every tool in ATA is free. There are no paid plans, no trial and nothing to unlock.',
  receipt: [
    [`${tools.filter((t) => !t.preview).length} PDF tools`, '$0'],
    [`Conversions between ${formats.length} kinds of file`, '$0'],
    ['Saved workflows', '$0'],
    ['Offline use', '$0'],
    ['Files without a watermark', '$0'],
  ] as [string, string][],
  questions: [
    ['Why is it free?', 'Your own device does the work. There is no processing server to run, so another file costs nothing extra.'],
    ['Do I need an account or a card?', 'No. ATA has no sign-up and never asks for payment details.'],
    ['Is there a limit?', 'ATA does not limit file size, pages or how many jobs you run. The real limit is your device\'s memory.'],
    ['Will my files be stamped?', 'No. Nothing is added to your pages unless you add it yourself, for example with [Watermark](watermark-pdf).'],
  ] as [string, string][],
}

export const questions: [string, string][] = [
  ['Where do my files go?', 'Nowhere. Your browser opens the file and does the work on your own device. ATA has no server that could receive it.'],
  ['Is there a size limit?', 'ATA sets none. Your device\'s memory is the real limit. Files up to about 200 MB are usually fine on a laptop, and less on a phone. Long videos need a computer.'],
  ['How do I install ATA?', 'In Chrome or Edge, use the install icon in the address bar. On an iPhone or iPad, open ATA in Safari, tap Share, then Add to Home Screen. On Android, open the browser menu and choose Install app.'],
  ['Does it work offline?', 'Yes, after your first visit. Conversions and OCR need one online run first, so your browser can keep the part that does the work: 6 MB for pictures, 12 MB for video and sound, 78 MB for Office files.'],
  ['Which formats can ATA convert?', `${formats.length} kinds, from HEIC photos and MP4 videos to Word, Excel, e-books, fonts and archives. The [Convert page](convert) lists them all and shows what each one can become.`],
  ['Does converting lower the quality?', 'Best is the normal setting. Pictures keep their full size, and video and sound are copied without a second round of compression where the new format allows it. Where a format has to drop something, such as the colours of a GIF, the page or the result says so.'],
  ['Can it open Pages, Numbers, Keynote, Visio or CAD files?', 'Not yet. Drop one on the page and ATA tells you how to save it as a type that works.'],
  ['Why does my converted Word file look different?', 'A PDF stores where each letter sits, not paragraphs or tables, so ATA has to rebuild them. If the Automatic layout moved something, try “Looks the same”. If your document uses a font that this device does not have, your word processor shows another one.'],
  ['Can ATA open a PDF if I forgot the password?', 'No. The password is part of the encryption, and ATA does not try to guess it.'],
  ['Is a signature made here legally binding?', 'Sign PDF places a picture of your signature, which is enough for many everyday agreements. If you need a certificate-based signature, use a signing service that offers one.'],
  ['Why is Translate marked as a preview?', 'Good translation needs an outside service, and none is connected. The screen shows how it would work, and it never makes a fake result.'],
]

export const articles: Record<string, { title: string; stock: string; updated?: string; parts: [string, string][] }> = {
  security: {
    title: 'How files are handled',
    stock: 'var(--mint)',
    parts: [
      ['Processing happens on your device', 'When you choose a file, the browser hands it to code running in this tab. That code reads it, changes it and builds the result in memory. No request carries your file or its contents.'],
      ['What is kept', 'Three things are stored in this browser: your saved workflows, your profile name, and a list of recent jobs with file names and sizes. The documents you work on are not stored, with one short exception: the first time you convert an Office file, the page may have to load again. Your file waits in this browser\'s own storage for that moment and is deleted as soon as the page is back. The one picture that can be is a watermark image you add to a saved workflow. You can clear the jobs list on the [My ATA](me) page, and [Privacy](privacy) lists everything.'],
      ['Passwords', 'Protect PDF uses AES-256. The password is used once to encrypt the file and is not saved anywhere.'],
      ['Redaction', 'Marked pages are redrawn as images with the boxes burned in. The text and pictures under a box no longer exist in the new file. Unmarked pages are copied as they are, so check them too.'],
      ['Check it yourself', 'Open your browser\'s network panel and run a tool. You will see ATA fetch parts of itself, and nothing being sent. Or run a tool once, turn off your connection and run it again.'],
    ],
  },
  about: {
    title: 'About ATA',
    stock: 'var(--tangerine)',
    parts: [
      ['Anything to Anything', 'ATA converts nearly any kind of file into another, and has a set of small tools for everyday paperwork: joining, splitting, shrinking, marking up and signing PDFs.'],
      ['Why it runs in the browser', 'Most paperwork is private. Browsers are now fast enough to handle it on the spot, so there is no need to send a contract or a medical letter to a server just to turn a page around.'],
      ['Built with', 'Open-source work by many people: LibreOffice for Office files, ImageMagick for pictures, FFmpeg and Mediabunny for video and sound, 7-Zip for archives, pdf.js and pdf-lib for PDFs, Tesseract for text recognition, and others. The [project page](https://github.com/kash-debug5/anythingtoanything-web#open-source-parts) lists them all with their licences and source code.'],
    ],
  },
  privacy: {
    title: 'Privacy',
    stock: 'var(--lilac)',
    updated: '28 December 2026',
    parts: [
      ['The short version', 'Your files stay on your device. ATA has no accounts, no ads, no analytics and no server that receives your documents.'],
      ['Your files', 'When you choose a file, your browser opens it and does the work in this tab. The file, its text and its passwords are not sent to ATA or to anyone else. [How files are handled](security) explains this and shows how to check it.'],
      ['What this browser remembers', 'ATA saves three things in your browser\'s own storage: the name you type on the [My ATA](me) page, your workflows with their settings, and your last 30 jobs. A job is listed with its tool, date, total size and up to five file names. A picture you add to a workflow\'s watermark step is saved with that workflow. None of this is sent anywhere.'],
      ['Files that wait for a moment', 'The converter for Office files only runs on a page that was loaded in a special way. On your first visit ATA may have to load the page again for that. The files you chose are kept in this browser\'s own storage while that happens, usually for a second or two, and are deleted as soon as the page is back. If you close the tab in that moment, clear this site\'s data to remove them.'],
      ['Offline copy', 'Your browser also keeps a copy of the site itself, such as its scripts, fonts, converters and text recognition data, so the tools open without a connection. It holds nothing of yours.'],
      ['How to delete it', 'Clear the jobs list and your name on [My ATA](me), and delete workflows on the [Workflows](workflows) page. To remove everything at once, clear the data for this site in your browser\'s settings. On a shared computer, use a private window and close it when you finish.'],
      ['Hosting', 'The site is hosted on GitHub Pages. Like any web host, GitHub sees each visitor\'s IP address when pages load, and it logs and stores those addresses for security. ATA does not receive those logs. GitHub\'s own rules are in the [GitHub Privacy Statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).'],
      ['Cookies and tracking', 'ATA sets no cookies and loads no scripts, fonts or images from other companies.'],
      ['Questions and changes', `Ask on the project\'s [GitHub page](${issues}). Posts there are public, so leave out private details and do not attach private files. If ATA starts handling data differently, this page and its date will change.`],
    ],
  },
  terms: {
    title: 'Terms',
    stock: 'var(--buff)',
    updated: '28 December 2026',
    parts: [
      ['Using ATA', 'ATA is free to use, for personal papers and for work. You do not need an account.'],
      ['Your files are yours', 'ATA claims no rights over your files or what you make from them. Only use files you have the right to change, copy or unlock.'],
      ['Check your results', 'Conversions can change layout, and text recognition makes mistakes. Compare important files with the original before you rely on them, and keep the original.'],
      ['Signatures, redaction and archives', 'Sign PDF adds a picture of a signature, not a certificate. Redact PDF only removes what you mark. PDF to PDF/A does not certify the result. If a law or a contract sets a standard, make sure your file meets it.'],
      ['Passwords', 'A password you set with Protect PDF cannot be recovered by ATA. Keep it somewhere safe.'],
      ['No guarantee', 'ATA is offered as it is. It may change, have faults or be unavailable, and no particular result is promised.'],
      ['Other names', 'Word, Excel and PowerPoint are products of Microsoft. ATA is an independent project and is not connected to Microsoft.'],
      ['Questions', `Ask on the project\'s [GitHub page](${issues}). Posts there are public.`],
    ],
  },
}
