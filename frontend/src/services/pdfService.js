import { requestBlob, requestJson } from './http';

// Use environment variable or default to production setup (nginx proxy)
const API_BASE_URL = (import.meta.env.VITE_API_URL || '/api/pdf').replace(/\/+$/, '');

// The browser sets the multipart Content-Type and its boundary for FormData.
const postForm = (endpoint, body) => requestJson(`${API_BASE_URL}${endpoint}`, { method: 'POST', body });

const downloadFile = (filename) => requestBlob(`${API_BASE_URL}/download/${filename}`);

// Helper function to perform operation and then download the result
const performOperationAndDownload = async (endpoint, formData, originalFilename) => {
  // Add original filename to formData if provided
  if (originalFilename) {
    formData.append('originalFilename', originalFilename);
  }
  
  // First, call the operation endpoint to get the result with filename
  const result = await postForm(endpoint, formData);
  
  if (!result.success) {
    throw new Error(result.message || 'Operation failed');
  }
  
  // Then download the file using the filename from the result
  return downloadFile(result.outputFilename);
};

export const pdfService = {
  // Merge multiple PDFs
  merge: async (files) => {
    const formData = new FormData();
    files.forEach((file) => {
      formData.append('files', file);
    });
    // Use first file's name as base for the merged output
    const originalFilename = files[0]?.name || 'document.pdf';
    return performOperationAndDownload('/merge', formData, originalFilename);
  },

  // Split PDF into individual pages or custom groups
  split: async (file, groups = null) => {
    const formData = new FormData();
    formData.append('file', file);
    if (groups) {
      formData.append('groups', groups);
    }
    formData.append('originalFilename', file.name);
    
    // Legacy split returns one ZIP artifact.
    const result = await postForm('/split', formData);
    
    if (!result.success) {
      throw new Error(result.message || 'Operation failed');
    }
    
    return {
      blob: await downloadFile(result.outputFilename),
      filenames: [result.outputFilename],
      message: result.message,
    };
  },

  // Extract specific pages
  extractPages: async (file, pages) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('pages', pages);
    return performOperationAndDownload('/extract', formData, file.name);
  },

  // Remove specific pages
  removePages: async (file, pages) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('pages', pages);
    return performOperationAndDownload('/remove', formData, file.name);
  },

  // Add text to PDF with font customization
  addText: async (file, text, x, y, page, fontSize = 12, fontName = 'HELVETICA', fontColor = '#000000') => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('text', text);
    formData.append('x', x);
    formData.append('y', y);
    formData.append('page', page);
    formData.append('fontSize', fontSize);
    formData.append('fontName', fontName);
    formData.append('fontColor', fontColor);
    return performOperationAndDownload('/add-text', formData, file.name);
  },

  // Add signature to PDF
  addSignature: async (file, signature, x, y, page) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('signature', signature);
    formData.append('x', x);
    formData.append('y', y);
    formData.append('page', page);
    return performOperationAndDownload('/add-signature', formData, file.name);
  },

  // Download file
  download: downloadFile,
};

// Helper function to trigger file download
export const downloadBlob = (blob, filename) => {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  
  try {
    document.body.appendChild(link);
    link.click();
  } finally {
    // Ensure cleanup happens even if click fails
    document.body.removeChild(link);
    // Use setTimeout to ensure the download has started before revoking
    setTimeout(() => {
      window.URL.revokeObjectURL(url);
    }, 100);
  }
};
