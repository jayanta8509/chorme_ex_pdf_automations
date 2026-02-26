// IMPORTANT: Replace this with your actual OpenAI API key
const OPENAI_API_KEY = 'YOUR_OPENAI_API_KEY_HERE';

// Configure PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = 'pdf.worker.min.js';

let pdfFile = null;
let extractedData = null;

const uploadArea = document.getElementById('uploadArea');
const pdfInput = document.getElementById('pdfInput');
const fileInfo = document.getElementById('fileInfo');
const extractBtn = document.getElementById('extractBtn');
const fillBtn = document.getElementById('fillBtn');
const status = document.getElementById('status');
const loader = document.getElementById('loader');
const extractedDataDiv = document.getElementById('extractedData');
const progressBar = document.getElementById('progressBar');
const progressFill = document.getElementById('progressFill');

// Upload area click
uploadArea.addEventListener('click', () => pdfInput.click());

// Drag and drop
uploadArea.addEventListener('dragover', (e) => {
  e.preventDefault();
  uploadArea.classList.add('dragover');
});

uploadArea.addEventListener('dragleave', () => {
  uploadArea.classList.remove('dragover');
});

uploadArea.addEventListener('drop', (e) => {
  e.preventDefault();
  uploadArea.classList.remove('dragover');
  const file = e.dataTransfer.files[0];
  if (file && file.type === 'application/pdf') {
    handlePDFUpload(file);
  } else {
    showStatus('Please drop a PDF file', 'error');
  }
});

// File input change
pdfInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (file) {
    handlePDFUpload(file);
  }
});

function handlePDFUpload(file) {
  pdfFile = file;
  fileInfo.textContent = `✓ ${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
  fileInfo.classList.add('show');
  extractBtn.disabled = false;
  showStatus('PDF uploaded successfully! Click "Extract Data" to continue.', 'success');
}

// Extract button
extractBtn.addEventListener('click', extractPDFData);

async function extractPDFData() {
  if (!pdfFile) return;

  extractBtn.disabled = true;
  fillBtn.disabled = true;
  loader.classList.add('show');
  progressBar.classList.add('show');
  showStatus('Reading PDF with AI...', 'info');

  try {
    // Step 1: Extract text from PDF using PDF.js
    setProgress(20);
    const pdfText = await extractTextFromPDF(pdfFile);
    setProgress(50);

    if (!pdfText || pdfText.trim().length === 0) {
      throw new Error('Could not extract text from PDF. The PDF might be image-based or empty.');
    }

    // Get current page URL for context
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const currentUrl = tab.url;

    setProgress(60);

    // Step 2: Send extracted text to OpenAI API for structured data extraction
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${OPENAI_API_KEY}`
      },
      body: JSON.stringify({
        model: 'gpt-4o',
        messages: [
          {
            role: 'user',
            content: `Extract ALL data from this PDF document that could be used to fill web forms. This might be a Bill of Lading, Invoice, Purchase Order, Shipping Document, or other business form.

Extract information such as:
- Company names (shipper, consignee, buyer, seller, notify party)
- Personal names and contact information
- Addresses (complete with street, city, state, zip, country)
- Phone numbers, emails, fax numbers
- Reference numbers (PO, invoice, booking, B/L, container numbers)
- Dates (shipment, delivery, issue dates)
- Cargo/product details (description, quantity, weight, measurements)
- Container/seal numbers
- Port information (origin, destination, loading, discharge)
- Vessel and voyage details
- HS codes, commodity codes
- Financial information (amounts, currency, payment terms)
- Any other relevant data fields

The current website is: ${currentUrl}

Here is the extracted text from the PDF:

"""${pdfText}"""

Return ONLY a JSON object with clear key-value pairs. Use descriptive keys. Example:
{
  "shipper_name": "ABC Company Ltd",
  "shipper_address": "123 Main St, New York, NY 10001",
  "consignee_name": "XYZ Corp",
  "booking_number": "BOOK123456",
  "container_number": "ABCU1234567",
  "total_weight": "25000",
  "cargo_description": "Electronic components"
}`
          }
        ],
        max_tokens: 2000
      })
    });

    setProgress(80);

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error?.message || 'API request failed');
    }

    const data = await response.json();
    let jsonText = data.choices[0].message.content;

    // Clean up response
    jsonText = jsonText.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();

    setProgress(90);

    extractedData = JSON.parse(jsonText);

    // Store in chrome storage
    await chrome.storage.local.set({ extractedData });

    setProgress(100);

    // Display extracted data
    extractedDataDiv.textContent = JSON.stringify(extractedData, null, 2);
    extractedDataDiv.classList.add('show');

    fillBtn.disabled = false;
    showStatus('✓ Data extracted successfully! Now click "Fill Form" to auto-complete the page.', 'success');

  } catch (error) {
    console.error('Extraction error:', error);
    showStatus(`Error: ${error.message}`, 'error');
    extractBtn.disabled = false;
  } finally {
    loader.classList.remove('show');
    setTimeout(() => {
      progressBar.classList.remove('show');
      setProgress(0);
    }, 1000);
  }
}

/**
 * Extract text from PDF using PDF.js
 */
async function extractTextFromPDF(file) {
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  let fullText = '';

  // Extract text from all pages
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const textContent = await page.getTextContent();

    // Extract text items and join them with spaces
    const pageText = textContent.items
      .map(item => item.str)
      .join(' ');

    fullText += pageText + '\n\n';

    // Update progress for multi-page PDFs
    if (pdf.numPages > 1) {
      const progress = 20 + ((i / pdf.numPages) * 30);
      setProgress(Math.round(progress));
    }
  }

  return fullText.trim();
}

// Fill form button
fillBtn.addEventListener('click', async () => {
  if (!extractedData) {
    showStatus('Please extract PDF data first', 'error');
    return;
  }

  fillBtn.disabled = true;
  showStatus('Analyzing page and filling form...', 'info');

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    // First, try to inject content script to ensure it's loaded
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['content.js']
    });

    // Wait a bit for the script to initialize
    await new Promise(resolve => setTimeout(resolve, 100));

    // Send message to content script to fill form
    await chrome.tabs.sendMessage(tab.id, {
      action: 'fillForm',
      data: extractedData
    });

    showStatus('✓ Form filling complete! Check the page.', 'success');

  } catch (error) {
    console.error('Fill error:', error);
    showStatus(`Error: ${error.message}`, 'error');
  } finally {
    fillBtn.disabled = false;
  }
});

function showStatus(message, type) {
  status.textContent = message;
  status.className = `status show ${type}`;
}

function setProgress(percent) {
  progressFill.style.width = `${percent}%`;
}

// Load saved data on popup open
chrome.storage.local.get(['extractedData'], (result) => {
  if (result.extractedData) {
    extractedData = result.extractedData;
    extractedDataDiv.textContent = JSON.stringify(extractedData, null, 2);
    extractedDataDiv.classList.add('show');
    fillBtn.disabled = false;
    showStatus('Previously extracted data loaded. You can fill forms now.', 'info');
  }
});
