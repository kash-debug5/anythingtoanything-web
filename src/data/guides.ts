/* The short guide under each tool: three steps, then answers that are true for that tool. */

export interface Guide {
  title: string
  steps: [string, string, string]
  questions: [string, string][]
}

export const guides: Record<string, Guide> = {
  'merge-pdf': {
    title: 'How to merge PDFs',
    steps: ['Choose two or more PDFs.', 'Drag them into order, and turn any that are sideways.', 'Select Merge PDF and download one file.'],
    questions: [
      ['Can I merge only some pages of a file?', 'Yes. Use Organize PDF, which shows every page of every file and lets you drop the ones you do not want.'],
      ['How do I stop a new file from starting on the back of a sheet?', 'Turn on “Start each file on a new sheet”. ATA then adds a blank page after any file with an odd number of pages.'],
    ],
  },
  'split-pdf': {
    title: 'How to split a PDF',
    steps: ['Choose a PDF.', 'Set the page ranges, or a fixed number of pages for each file.', 'Select Split PDF. Several files download together as a ZIP.'],
    questions: [
      ['Can I get every page as its own file?', 'Yes. Choose “Fixed size” and set it to one page per file.'],
      ['Can the ranges end up in one PDF?', 'Yes. Turn on “Save all ranges as one PDF”.'],
    ],
  },
  'remove-pages': {
    title: 'How to remove pages from a PDF',
    steps: ['Choose a PDF.', 'Select the pages to remove, or type them, such as 2, 5-8.', 'Select Remove pages and download what is left.'],
    questions: [
      ['Is my original file changed?', 'No. ATA makes a new file, and the original stays as it was.'],
      ['How do I select many pages quickly?', 'Select the first page, hold Shift, then select the last one.'],
    ],
  },
  'extract-pages': {
    title: 'How to extract pages from a PDF',
    steps: ['Choose a PDF.', 'Select the pages to keep, or type them, such as 1, 3-4.', 'Save them as one PDF or as one file each.'],
    questions: [
      ['How is this different from Split PDF?', 'Extract pages saves only the pages you pick. Split PDF divides the file into ranges.'],
      ['Is anything else copied along?', 'No. The new file holds only the pages you chose and what they need to display.'],
    ],
  },
  'organize-pdf': {
    title: 'How to reorder PDF pages',
    steps: ['Choose one or more PDFs.', 'Drag pages into place. Turn, delete or add blank pages as you go.', 'Select Save PDF to get one file.'],
    questions: [
      ['Can I undo a mistake?', 'Yes. Use the undo and redo buttons above the pages, or your usual keyboard shortcut.'],
      ['Can I move pages without a mouse?', 'Yes. Focus a page, press Space to pick it up, move it with the arrow keys and press Space again to drop it.'],
    ],
  },
  'scan-to-pdf': {
    title: 'How to scan paper with your phone',
    steps: ['Open this page on your phone and photograph each page.', 'Pick a look: Document, Grey or Photo.', 'Select Create PDF and download the result.'],
    questions: [
      ['Do I need a scanner app?', 'No. The button opens your phone\'s camera. On a computer you can choose photos you already have.'],
      ['Can I search the text afterwards?', 'Yes, for English text. Send the finished PDF to OCR PDF.'],
    ],
  },
  'compress-pdf': {
    title: 'How to make a PDF smaller',
    steps: ['Choose one or more PDFs.', 'Pick Strong, Balanced or Light.', 'Select Compress PDF and compare the sizes on the next screen.'],
    questions: [
      ['Will the text get blurry?', 'No. Only pictures are made smaller. Text stays sharp and selectable.'],
      ['Why did my file hardly change?', 'Most of the saving comes from pictures. A file that is mostly text is often small already, and ATA keeps the original if it cannot do better.'],
    ],
  },
  'repair-pdf': {
    title: 'How to repair a damaged PDF',
    steps: ['Choose the PDF that will not open.', 'Select Repair PDF.', 'Check the note on the next screen to see what was recovered.'],
    questions: [
      ['Can every file be fixed?', 'No. ATA rebuilds the file\'s structure first. If that fails, it saves each page it can still read as an image.'],
      ['Is the damaged file overwritten?', 'No. You get a new file, so keep the damaged one until you have checked the result.'],
    ],
  },
  'ocr-pdf': {
    title: 'How to make a scanned PDF searchable',
    steps: ['Choose a scanned PDF.', 'Select Recognize text and wait a few seconds for each page.', 'Download a copy you can search and select.'],
    questions: [
      ['Which languages does it read?', 'English.'],
      ['Does the page look different afterwards?', 'No. The recognized words are placed invisibly over the scan. Recognition makes mistakes, so check names and numbers.'],
    ],
  },
  'pdf-to-pdfa': {
    title: 'How to convert a PDF to PDF/A',
    steps: ['Choose one or more PDFs.', 'Pick a level. PDF/A-2b suits most uses.', 'Select Convert to PDF/A and download the archive copy.'],
    questions: [
      ['Is the result certified?', 'No. ATA adds the archive metadata and colour profile. If you must prove conformance, check the file with a validator such as veraPDF.'],
      ['Why could validation fail?', 'The usual reason is a font that was never embedded in the original file.'],
    ],
  },
  'jpg-to-pdf': {
    title: 'How to turn images into a PDF',
    steps: ['Choose your images.', 'Drag them into page order, then set the page size and margin.', 'Select Convert to PDF and download.'],
    questions: [
      ['Which image types work?', 'JPG, PNG, HEIC from iPhones, WebP, TIFF, GIF, BMP, AVIF, SVG, Photoshop and camera RAW files, and more.'],
      ['Do my photos lose quality?', 'No. JPG and PNG images go into the PDF exactly as they are. Other types are changed as little as possible, at full size.'],
      ['Can I get one PDF for each image?', 'Yes. Turn off “Put all images in one PDF”.'],
    ],
  },
  'word-to-pdf': {
    title: 'How to convert Word to PDF',
    steps: ['Choose one or more Word files: DOCX, DOC, ODT or RTF.', 'Put them in the order you like. Page size and margins come from the document.', 'Select Convert to PDF and download.'],
    questions: [
      ['Will it look exactly like Word?', 'Very nearly. Fonts, columns, tables, pictures, headers and page numbers are kept. Where a font is not free to use, a lookalike with the same widths takes its place, so a line can break differently here and there.'],
      ['Do older .doc files work?', 'Yes. So do ODT files from LibreOffice and RTF files.'],
      ['Does it need a download?', 'Nothing to install. The first conversion fetches about 78 MB into your browser, which keeps it. After that it starts quickly and works without a connection.'],
    ],
  },
  'powerpoint-to-pdf': {
    title: 'How to convert PowerPoint to PDF',
    steps: ['Choose one or more presentations: PPTX, PPT or ODP.', 'Select Convert to PDF.', 'Download a PDF with one page for each slide.'],
    questions: [
      ['What is kept from my slides?', 'Themes, text, pictures, tables, shapes and charts, where they sit on each slide. Animations, sound and video are left out, because a PDF page stands still.'],
      ['Are speaker notes included?', 'No. The PDF holds the slides only.'],
      ['Does it need a download?', 'Nothing to install. The first conversion fetches about 78 MB into your browser, which keeps it. After that it starts quickly and works without a connection.'],
    ],
  },
  'excel-to-pdf': {
    title: 'How to convert Excel to PDF',
    steps: ['Choose one or more spreadsheets: XLSX, XLS, ODS or CSV.', 'For wide tables, turn on “Fit each sheet on one page”.', 'Select Convert to PDF and download.'],
    questions: [
      ['Are all sheets included?', 'Yes, one after the other. Colours, borders and charts are kept.'],
      ['Why do some cells show ###### in Excel but not here?', 'That sign means a column is too narrow for its number. ATA widens such columns before it makes the PDF.'],
      ['Does it need a download?', 'Nothing to install. The first conversion fetches about 78 MB into your browser, which keeps it. After that it starts quickly and works without a connection.'],
    ],
  },
  'html-to-pdf': {
    title: 'How to convert HTML to PDF',
    steps: ['Save the web page from your browser as an .html file, then choose it here.', 'Set the page size and orientation.', 'Select Convert to PDF and download.'],
    questions: [
      ['Can I paste a web address?', 'No. ATA has no server to fetch pages with, so it works from a saved file.'],
      ['Will it look like the website?', 'Close to it, but not the same. Colours, boxes, columns and tables are kept and fitted to the page. Pictures that the page loads from the internet are left out, because ATA opens no connections for your file.'],
      ['Does it need a download?', 'Nothing to install. The first conversion fetches about 78 MB into your browser, which keeps it. After that it starts quickly and works without a connection.'],
    ],
  },
  'pdf-to-jpg': {
    title: 'How to convert a PDF to JPG',
    steps: ['Choose one or more PDFs.', 'Pick JPG, PNG or WebP, then a resolution.', 'Select Convert to images. Several images download together as a ZIP.'],
    questions: [
      ['Which resolution should I pick?', 'Screen (96 dpi) for sharing, Good (150) for reading, Print (300) for paper.'],
      ['JPG or PNG?', 'JPG is smaller and suits photos. PNG keeps fine lines and text crisp.'],
    ],
  },
  'pdf-to-word': {
    title: 'How to convert a PDF to Word',
    steps: ['Choose one or more PDFs.', 'Pick a layout. Automatic suits most files.', 'Select Convert to Word, then download the DOCX and edit it.'],
    questions: [
      ['Will it look like the PDF?', 'Very close. Fonts, sizes, colours, pictures, lines and tables are kept. Pages with a complex layout use text boxes, so that everything stays where it was.'],
      ['Which layout is best for editing?', '“Easy to edit” gives normal paragraphs that flow from page to page. “Looks the same” keeps every page as it was.'],
      ['Can I convert a scan?', 'Run OCR PDF on it first. Without that, scanned pages go into the Word file as pictures.'],
    ],
  },
  'pdf-to-powerpoint': {
    title: 'How to convert a PDF to PowerPoint',
    steps: ['Choose one or more PDFs.', 'Select Convert to PowerPoint.', 'Download a PPTX with one slide for each page.'],
    questions: [
      ['Can I edit the text on the slides?', 'Yes. Words become text boxes in the same place, with their fonts and colours, and pictures become pictures you can move.'],
      ['What about scanned pages?', 'They are placed as pictures. Run OCR PDF first if you need the words.'],
    ],
  },
  'pdf-to-excel': {
    title: 'How to get PDF tables into Excel',
    steps: ['Choose one or more PDFs.', 'Select Convert to Excel.', 'Download an XLSX with one sheet for each page.'],
    questions: [
      ['Which tables convert well?', 'Simple ones with clear columns. ATA works out columns from where text sits, so merged cells may need tidying.'],
      ['Can it read a scanned table?', 'Not directly. Run OCR PDF first, then convert the result.'],
    ],
  },
  'pdf-to-text': {
    title: 'How to get the text out of a PDF',
    steps: ['Choose one or more PDFs.', 'Select Get the text.', 'Copy it from the page or download a TXT file.'],
    questions: [
      ['Why is the result empty?', 'The pages are probably scans. Run OCR PDF first.'],
      ['Are headings and tables kept?', 'Not in plain text. Use PDF to Markdown if you want to keep them.'],
    ],
  },
  'pdf-to-markdown': {
    title: 'How to convert a PDF to Markdown',
    steps: ['Choose one or more PDFs.', 'Select Convert to Markdown.', 'Copy it from the page or download an MD file.'],
    questions: [
      ['What is kept?', 'Headings, lists, tables and web links. Pictures are left out.'],
      ['How are headings found?', 'By size. The largest text in the file becomes the top heading, and the next size down the one below it.'],
    ],
  },
  'edit-pdf': {
    title: 'How to edit a PDF',
    steps: ['Choose a PDF.', 'Add text, images, highlights, boxes or drawings, and drag them into place.', 'Select Save changes and download.'],
    questions: [
      ['Can I change the words already in the PDF?', 'No. This tool adds things on top of the page. To rewrite the text, use PDF to Word.'],
      ['Can I cover up private details with a box?', 'Use Redact PDF instead. A box drawn here only hides the text, and it can still be copied.'],
    ],
  },
  'pdf-forms': {
    title: 'How to fill in a PDF form',
    steps: ['Choose a PDF with form fields.', 'Type into the fields on the page.', 'Select Save form and download.'],
    questions: [
      ['My form has no fields. What now?', 'Use Edit PDF to place text anywhere on the page.'],
      ['Can I stop others from changing my answers?', 'Turn on “Lock answers”. The fields then become normal page content.'],
    ],
  },
  'rotate-pdf': {
    title: 'How to rotate a PDF',
    steps: ['Choose one or more PDFs.', 'Turn all files together, or one at a time on its card.', 'Select Rotate PDF and download.'],
    questions: [
      ['Can I turn just one page?', 'Yes. Use Organize PDF, which has a turn button on every page.'],
      ['Does turning lower the quality?', 'No. The pages are turned, not redrawn.'],
    ],
  },
  'page-numbers': {
    title: 'How to add page numbers to a PDF',
    steps: ['Choose one or more PDFs.', 'Set the position, style, size and colour.', 'Select Add page numbers and download.'],
    questions: [
      ['Can I skip the cover?', 'Yes. Set “First page to number” to 2.'],
      ['Can the count start somewhere else?', 'Yes. Set “Start counting at” to any number, for example to continue from another file.'],
    ],
  },
  'watermark-pdf': {
    title: 'How to add a watermark to a PDF',
    steps: ['Choose one or more PDFs.', 'Type your text or pick an image, then set its size, angle and opacity.', 'Select Add watermark and download.'],
    questions: [
      ['Can I use my logo?', 'Yes. Set the stamp to Image. A PNG with a clear background looks best.'],
      ['Can someone remove the watermark?', 'With the right software, yes. A watermark marks a document but does not protect it.'],
    ],
  },
  'crop-pdf': {
    title: 'How to crop a PDF',
    steps: ['Choose a PDF.', 'Drag the frame around the part you want.', 'Apply it to all pages or just this one, then download.'],
    questions: [
      ['Is the cropped part deleted?', 'No. It is hidden, and other software can bring it back. Use Redact PDF to remove content for good.'],
      ['Can I move the frame with the keyboard?', 'Yes. Focus the frame, then use the arrow keys to move it and Shift with the arrow keys to resize it.'],
    ],
  },
  'unlock-pdf': {
    title: 'How to remove a password from a PDF',
    steps: ['Choose a locked PDF.', 'Type its password on the card.', 'Select Unlock PDF and download a copy that opens freely.'],
    questions: [
      ['Can ATA open a file if I forgot the password?', 'No. The password is part of the encryption, and ATA does not try to guess it.'],
      ['Is my password sent anywhere?', 'No. It is used in this tab to open the file and is not saved.'],
    ],
  },
  'protect-pdf': {
    title: 'How to put a password on a PDF',
    steps: ['Choose one or more PDFs.', 'Type a password twice, and decide whether to allow printing and copying.', 'Select Protect PDF and download.'],
    questions: [
      ['How strong is the encryption?', 'AES-256. A long password matters more than anything else, so use several words.'],
      ['What if I lose the password?', 'It cannot be recovered from the file. Keep an unprotected copy somewhere safe.'],
    ],
  },
  'sign-pdf': {
    title: 'How to sign a PDF',
    steps: ['Choose a PDF.', 'Draw, type or upload your signature, then drag it into place.', 'Select Sign PDF and download.'],
    questions: [
      ['Is this a certified digital signature?', 'No. It places a picture of your signature, which is enough for many everyday agreements. If you need a certificate, use a signing service that offers one.'],
      ['Can I add the date?', 'Yes. “Today\'s date” and “Text” place both next to your signature.'],
    ],
  },
  'redact-pdf': {
    title: 'How to redact a PDF',
    steps: ['Choose a PDF.', 'Draw a box over anything private, on every page where it appears.', 'Select Redact PDF, then check the result before you share it.'],
    questions: [
      ['Can the hidden text be recovered?', 'Not from under a box. Marked pages are rebuilt as images, so the text is no longer in the file.'],
      ['Are the other pages checked for me?', 'No. Unmarked pages are copied as they are, so look for the same details there too.'],
    ],
  },
  'compare-pdf': {
    title: 'How to compare two PDFs',
    steps: ['Choose the old version and the new one.', 'Step through the pages. Removed words and added words are marked in different colours.', 'Select Save report to keep a list of the changes.'],
    questions: [
      ['Does it notice changed pictures?', 'No. It compares words, page by page.'],
      ['Can I compare scans?', 'Run OCR PDF on both files first, so there is text to compare.'],
    ],
  },
  'summarize-pdf': {
    title: 'How to summarize a PDF',
    steps: ['Choose a PDF.', 'Pick a length: Short, Medium or Long.', 'Select Summarize, then copy or download the key points.'],
    questions: [
      ['Is AI involved?', 'No AI service is. ATA picks the sentences that carry the most of the document\'s own key words and quotes them word for word.'],
      ['Can I rely on it?', 'Use it to decide what to read. Read the document itself before you act on it.'],
    ],
  },
  'translate-pdf': {
    title: 'What this preview shows',
    steps: ['Choose a PDF or a sample.', 'Pick a language.', 'See the screens. Nothing is translated and no file is made.'],
    questions: [
      ['Why does it not translate?', 'Good translation needs an outside service, and none is connected.'],
      ['Will my file be sent somewhere?', 'No. The preview does not read the text or send anything.'],
    ],
  },
}
