// Content script - runs on all web pages
// Listens for messages from popup and fills forms

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'fillForm') {
    fillFormWithData(request.data);
    sendResponse({ success: true });
  }
  return true;
});

async function fillFormWithData(data) {
  console.log('AI Form Filler: Starting auto-fill with data:', data);
  
  // Get all form fields on the page
  const inputs = document.querySelectorAll('input, textarea, select');
  let filledCount = 0;
  
  // Create a mapping of common field patterns
  const fieldMappings = createFieldMappings(data);
  
  inputs.forEach(input => {
    if (input.type === 'submit' || input.type === 'button' || input.type === 'hidden') {
      return; // Skip buttons and hidden fields
    }
    
    const field = analyzeField(input);
    const value = findMatchingValue(field, fieldMappings, data);
    
    if (value) {
      fillField(input, value);
      filledCount++;
      
      // Highlight filled field
      highlightField(input);
    }
  });
  
  // Show notification
  showNotification(`✓ Auto-filled ${filledCount} fields!`);
  console.log(`AI Form Filler: Filled ${filledCount} fields`);
}

function analyzeField(input) {
  // Analyze input field to determine what data it needs
  const name = (input.name || '').toLowerCase();
  const id = (input.id || '').toLowerCase();
  const placeholder = (input.placeholder || '').toLowerCase();
  const label = getFieldLabel(input).toLowerCase();
  const type = input.type;
  
  return {
    element: input,
    name,
    id,
    placeholder,
    label,
    type,
    combined: `${name} ${id} ${placeholder} ${label}`
  };
}

function getFieldLabel(input) {
  // Try to find associated label
  if (input.id) {
    const label = document.querySelector(`label[for="${input.id}"]`);
    if (label) return label.textContent;
  }
  
  // Check parent label
  const parentLabel = input.closest('label');
  if (parentLabel) return parentLabel.textContent;
  
  // Check previous sibling
  const prev = input.previousElementSibling;
  if (prev && (prev.tagName === 'LABEL' || prev.tagName === 'SPAN')) {
    return prev.textContent;
  }
  
  return '';
}

function createFieldMappings(data) {
  // Create a searchable mapping of data
  const mappings = {};
  
  for (const [key, value] of Object.entries(data)) {
    const normalizedKey = key.toLowerCase().replace(/_/g, ' ');
    mappings[normalizedKey] = value;
    
    // Add variations
    if (normalizedKey.includes('name')) {
      mappings['name'] = value;
    }
    if (normalizedKey.includes('address')) {
      mappings['address'] = value;
    }
    if (normalizedKey.includes('email')) {
      mappings['email'] = value;
    }
    if (normalizedKey.includes('phone')) {
      mappings['phone'] = value;
      mappings['telephone'] = value;
    }
    if (normalizedKey.includes('date')) {
      mappings['date'] = value;
    }
    if (normalizedKey.includes('number')) {
      mappings['number'] = value;
    }
  }
  
  return mappings;
}

function findMatchingValue(field, mappings, data) {
  const searchText = field.combined;
  
  // Direct match patterns
  const patterns = [
    // Names
    { regex: /\b(shipper|sender|from).*name/i, keys: ['shipper_name', 'sender_name', 'from_name'] },
    { regex: /\b(consignee|receiver|to).*name/i, keys: ['consignee_name', 'receiver_name', 'to_name'] },
    { regex: /\b(company|organization|firm).*name/i, keys: ['company_name', 'shipper_name', 'consignee_name'] },
    { regex: /\b(contact|person).*name/i, keys: ['contact_name', 'name'] },
    { regex: /\bfirst.*name/i, keys: ['first_name', 'name'] },
    { regex: /\blast.*name/i, keys: ['last_name', 'surname'] },
    { regex: /\bfull.*name/i, keys: ['name', 'full_name', 'shipper_name'] },
    
    // Addresses
    { regex: /\b(shipper|sender|from).*address/i, keys: ['shipper_address', 'sender_address', 'from_address'] },
    { regex: /\b(consignee|receiver|to).*address/i, keys: ['consignee_address', 'receiver_address', 'to_address'] },
    { regex: /\bstreet/i, keys: ['street', 'address', 'shipper_address'] },
    { regex: /\bcity/i, keys: ['city', 'shipper_city', 'consignee_city'] },
    { regex: /\bstate|province/i, keys: ['state', 'province', 'shipper_state'] },
    { regex: /\bzip|postal/i, keys: ['zip', 'postal_code', 'zipcode'] },
    { regex: /\bcountry/i, keys: ['country', 'shipper_country', 'consignee_country'] },
    
    // Contact
    { regex: /\bemail/i, keys: ['email', 'shipper_email', 'contact_email'] },
    { regex: /\bphone|tel/i, keys: ['phone', 'telephone', 'shipper_phone', 'contact_phone'] },
    { regex: /\bfax/i, keys: ['fax', 'fax_number'] },
    
    // Shipping
    { regex: /\bcontainer.*number/i, keys: ['container_number', 'container_no'] },
    { regex: /\bseal.*number/i, keys: ['seal_number', 'seal_no'] },
    { regex: /\bbooking.*number/i, keys: ['booking_number', 'booking_no', 'booking_ref'] },
    { regex: /\bb\/l|bill.*lading/i, keys: ['bill_of_lading', 'bl_number', 'bl_no'] },
    { regex: /\bpo.*number|purchase.*order/i, keys: ['po_number', 'purchase_order', 'po'] },
    { regex: /\binvoice.*number/i, keys: ['invoice_number', 'invoice_no'] },
    { regex: /\breference.*number/i, keys: ['reference_number', 'ref_no', 'reference'] },
    
    // Cargo
    { regex: /\bdescription|commodity/i, keys: ['description', 'cargo_description', 'commodity'] },
    { regex: /\bquantity/i, keys: ['quantity', 'qty', 'pieces'] },
    { regex: /\bweight/i, keys: ['weight', 'total_weight', 'gross_weight'] },
    { regex: /\bvolume/i, keys: ['volume', 'cbm'] },
    { regex: /\bhs.*code/i, keys: ['hs_code', 'hscode', 'tariff_code'] },
    
    // Ports
    { regex: /\bport.*loading|origin.*port/i, keys: ['port_of_loading', 'origin_port', 'loading_port'] },
    { regex: /\bport.*discharge|destination.*port/i, keys: ['port_of_discharge', 'destination_port', 'discharge_port'] },
    { regex: /\bvessel/i, keys: ['vessel', 'vessel_name', 'ship_name'] },
    { regex: /\bvoyage/i, keys: ['voyage', 'voyage_number'] },
    
    // Dates
    { regex: /\bshipment.*date|ship.*date/i, keys: ['shipment_date', 'shipping_date', 'etd'] },
    { regex: /\bdelivery.*date|arrival.*date/i, keys: ['delivery_date', 'arrival_date', 'eta'] },
    { regex: /\bissue.*date/i, keys: ['issue_date', 'date'] },
    { regex: /\bdate/i, keys: ['date', 'shipment_date', 'issue_date'] }
  ];
  
  // Try pattern matching
  for (const pattern of patterns) {
    if (pattern.regex.test(searchText)) {
      for (const key of pattern.keys) {
        if (data[key]) {
          return data[key];
        }
      }
    }
  }
  
  // Try fuzzy matching on field name/id
  for (const [key, value] of Object.entries(data)) {
    const normalizedKey = key.toLowerCase().replace(/_/g, '');
    const normalizedSearch = searchText.replace(/\s+/g, '');
    
    if (normalizedSearch.includes(normalizedKey) || normalizedKey.includes(normalizedSearch)) {
      return value;
    }
  }
  
  return null;
}

function fillField(input, value) {
  // Handle different input types
  if (input.tagName === 'SELECT') {
    // Try to find matching option
    const options = Array.from(input.options);
    const match = options.find(opt => 
      opt.value.toLowerCase() === value.toLowerCase() ||
      opt.text.toLowerCase() === value.toLowerCase()
    );
    if (match) {
      input.value = match.value;
    }
  } else if (input.type === 'checkbox') {
    input.checked = ['yes', 'true', '1', 'on'].includes(String(value).toLowerCase());
  } else if (input.type === 'radio') {
    if (input.value.toLowerCase() === value.toLowerCase()) {
      input.checked = true;
    }
  } else if (input.type === 'date') {
    // Try to format date
    input.value = formatDate(value);
  } else {
    // Text input, textarea, etc.
    input.value = value;
  }
  
  // Trigger events to ensure the page recognizes the change
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  input.dispatchEvent(new Event('blur', { bubbles: true }));
}

function formatDate(dateStr) {
  try {
    const date = new Date(dateStr);
    if (!isNaN(date.getTime())) {
      return date.toISOString().split('T')[0]; // YYYY-MM-DD
    }
  } catch (e) {
    // Return as-is if can't parse
  }
  return dateStr;
}

function highlightField(input) {
  const originalBorder = input.style.border;
  const originalBackground = input.style.background;
  
  input.style.border = '2px solid #4CAF50';
  input.style.background = '#e8f5e9';
  
  setTimeout(() => {
    input.style.border = originalBorder;
    input.style.background = originalBackground;
  }, 2000);
}

function showNotification(message) {
  // Create notification element
  const notification = document.createElement('div');
  notification.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    background: #4CAF50;
    color: white;
    padding: 16px 24px;
    border-radius: 8px;
    box-shadow: 0 4px 12px rgba(0,0,0,0.3);
    z-index: 999999;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif;
    font-size: 14px;
    font-weight: 600;
    animation: slideIn 0.3s ease-out;
  `;
  
  // Add animation
  const style = document.createElement('style');
  style.textContent = `
    @keyframes slideIn {
      from {
        transform: translateX(400px);
        opacity: 0;
      }
      to {
        transform: translateX(0);
        opacity: 1;
      }
    }
  `;
  document.head.appendChild(style);
  
  notification.textContent = message;
  document.body.appendChild(notification);
  
  setTimeout(() => {
    notification.style.animation = 'slideIn 0.3s ease-out reverse';
    setTimeout(() => notification.remove(), 300);
  }, 3000);
}