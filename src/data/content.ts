/* Placeholder business copy. Replace the plans and legal text before launch. */

export const plans = [
  { name: 'Free', price: '$0', per: 'forever', stock: 'var(--sky)', points: ['Every tool', 'No account and no upload', 'Works offline once installed'], action: 'Start with a tool', to: 'home' },
  { name: 'Plus', price: '$5', per: 'a month', stock: 'var(--canary)', points: ['Everything in Free', 'Workflows on all your devices', 'Extra OCR languages'], action: null, to: '' },
  { name: 'Team', price: '$12', per: 'a person, a month', stock: 'var(--tangerine)', points: ['Everything in Plus', 'Shared workflows', 'Company stamp and defaults'], action: null, to: '' },
]

export const questions: [string, string][] = [
  ['Where do my files go?', 'Nowhere. Your browser opens the file and does the work on your own device. ATA has no server that could receive it.'],
  ['Is there a size limit?', 'ATA sets none. Your device\'s memory is the real limit. Files up to about 200 MB are usually fine on a laptop, and less on a phone.'],
  ['How do I install ATA?', 'In Chrome or Edge, use the install icon in the address bar. On an iPhone or iPad, open ATA in Safari, tap Share, then Add to Home Screen. On Android, open the browser menu and choose Install app.'],
  ['Does it work offline?', 'Yes, after your first visit. OCR needs one online run first, so it can save its recognition data.'],
  ['Why does my converted Word file look different?', 'A PDF stores where each letter sits, not paragraphs or tables. ATA rebuilds the text and headings, but complex layouts come out simpler than the original.'],
  ['Can ATA open a PDF if I forgot the password?', 'No. The password is part of the encryption, and ATA does not try to guess it.'],
  ['Is a signature made here legally binding?', 'Sign PDF places a picture of your signature, which is enough for many everyday agreements. If you need a certificate-based signature, use a signing service that offers one.'],
  ['Why is Translate marked as a preview?', 'Good translation needs an outside service, and none is connected. The screen shows how it would work, and it never makes a fake result.'],
]

export const articles: Record<string, { title: string; stock: string; parts: [string, string][] }> = {
  security: {
    title: 'How files are handled',
    stock: 'var(--mint)',
    parts: [
      ['Processing happens on your device', 'When you choose a file, the browser hands it to code running in this tab. That code reads it, changes it and builds the result in memory. No request carries your file or its contents.'],
      ['What is kept', 'Three things are stored in this browser: your saved workflows, your profile name, and a list of recent jobs with file names and sizes. The files themselves are not stored. You can clear the list on the My ATA page.'],
      ['Passwords', 'Protect PDF uses AES-256. The password is used once to encrypt the file and is not saved anywhere.'],
      ['Redaction', 'Marked pages are redrawn as images with the boxes burned in. The text and pictures under a box no longer exist in the new file. Unmarked pages are copied as they are, so check them too.'],
      ['Check it yourself', 'Open your browser\'s network panel and run a tool, or turn off your connection after the page has loaded. The tools keep working.'],
    ],
  },
  about: {
    title: 'About ATA',
    stock: 'var(--tangerine)',
    parts: [
      ['Anything to Anything', 'ATA is a set of small tools for everyday paperwork: joining, splitting, shrinking, converting, marking up and signing files.'],
      ['Why it runs in the browser', 'Most paperwork is private. Browsers are now fast enough to handle it on the spot, so there is no need to send a contract or a medical letter to a server just to turn a page around.'],
      ['Built with', 'pdf.js and pdf-lib for reading and writing PDFs, Tesseract for text recognition, and Mammoth, docx, PptxGenJS and JSZip for office files.'],
    ],
  },
  privacy: {
    title: 'Privacy',
    stock: 'var(--lilac)',
    parts: [
      ['Placeholder text', 'This page describes how the app behaves. It is not a reviewed legal policy. Replace it before you launch.'],
      ['Files', 'Files are processed in your browser and are not sent to ATA or to anyone else.'],
      ['Data in this browser', 'Workflows, your profile name and the recent jobs list stay in this browser\'s storage until you clear them.'],
      ['Tracking', 'The app contains no analytics, ads or third-party scripts.'],
    ],
  },
  terms: {
    title: 'Terms',
    stock: 'var(--buff)',
    parts: [
      ['Placeholder text', 'This page holds the place of your terms of service. It has no legal effect. Replace it before you launch.'],
      ['Check your results', 'Conversions can change layout, and text recognition makes mistakes. Compare important files with the original before you rely on them.'],
    ],
  },
}
