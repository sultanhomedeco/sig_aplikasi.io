/**
 * Jepara Furniture Stock GIS
 * Application Logic
 */

// --- Global State ---
let map;
let villages = [];
let markers = {}; // Store marker objects by village ID
let isAddingMode = false;
let currentVillageId = null;

// --- Constants ---
const STORAGE_KEY = 'jepara_furni_data';
const DEFAULT_CENTER = [-6.58, 110.67]; // Approximate center of Jepara
const DEFAULT_ZOOM = 12;

// --- Initialization ---
document.addEventListener('DOMContentLoaded', () => {
    initMap();
    loadData();
    updateDashboard();
    setupEventListeners();
});

function initMap() {
    // Initialize Leaflet Map
    map = L.map('map').setView(DEFAULT_CENTER, DEFAULT_ZOOM);

    // Add Dark/Modern Tile Layer (CartoDB Dark Matter)
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
        subdomains: 'abcd',
        maxZoom: 19
    }).addTo(map);

    // Map Click Event (For adding villages)
    map.on('click', onMapClick);
}

function loadData() {
    const data = localStorage.getItem(STORAGE_KEY);
    if (data) {
        villages = JSON.parse(data);
        renderAllMarkers();
    } else {
        // Seed initial data if empty
        seedData();
    }
}

function saveData() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(villages));
    updateDashboard();
}

function seedData() {
    // Example Initial Data
    villages = [
        {
            id: Date.now(),
            name: 'Desa Tahunan',
            desc: 'Pusat furniture jati berkualitas.',
            lat: -6.608,
            lng: 110.68,
            products: [
                { id: 1, name: 'Kursi Tamu Jati', category: 'Kursi', price: 2500000, stock: 15 }
            ]
        }
    ];
    saveData();
    renderAllMarkers();
}

// --- Map & Markers ---

function onMapClick(e) {
    if (!isAddingMode) return;

    const lat = e.latlng.lat;
    const lng = e.latlng.lng;
    
    // Open Modal
    document.getElementById('village-lat').value = lat;
    document.getElementById('village-lng').value = lng;
    
    // Reset form
    document.getElementById('village-name').value = '';
    document.getElementById('village-desc').value = '';
    
    toggleModal('modal-village', true);
    
    // Exit add mode
    setAddMode(false);
}

function renderAllMarkers() {
    // Clear existing
    // Note: In a real app we might diff, but full redraw is fine for this scale
    // We need to keep track of markers to remove them if we wanted to support delete village (not in MVP reqs but good practice)
    
    villages.forEach(village => {
        if (!markers[village.id]) {
            addMarkerToMap(village);
        }
    });
}

function addMarkerToMap(village) {
    const marker = L.marker([village.lat, village.lng]).addTo(map);
    
    // Custom Popup Content
    const popupContent = `
        <div style="min-width: 200px;">
            <h3 style="margin: 0 0 5px 0; font-size: 16px; color: #333;">${village.name}</h3>
            <p style="margin: 0 0 10px 0; font-size: 13px; color: #666;">${village.desc}</p>
            <div style="font-size: 12px; margin-bottom: 8px;">
                <strong>${calTotalStock(village)}</strong> produk items tersedia.
            </div>
            <button onclick="openStockManagement(${village.id})" 
                style="width: 100%; padding: 6px; background: #4f46e5; color: white; border: none; border-radius: 4px; cursor: pointer;">
                Kelola Stok
            </button>
        </div>
    `;
    
    marker.bindPopup(popupContent);
    markers[village.id] = marker;
}

// --- Logic: Add Village ---

function handleAddVillage(e) {
    e.preventDefault();
    
    const name = document.getElementById('village-name').value;
    const desc = document.getElementById('village-desc').value;
    const lat = parseFloat(document.getElementById('village-lat').value);
    const lng = parseFloat(document.getElementById('village-lng').value);
    
    const newVillage = {
        id: Date.now(),
        name,
        desc,
        lat,
        lng,
        products: []
    };
    
    villages.push(newVillage);
    saveData();
    addMarkerToMap(newVillage);
    
    toggleModal('modal-village', false);
    
    // Pan to new marker
    map.flyTo([lat, lng], 14);
}

// --- Logic: Stock Management ---

// Expose to global scope for popup onclick
window.openStockManagement = function(id) {
    currentVillageId = id;
    const village = villages.find(v => v.id === id);
    if (!village) return;

    document.getElementById('stock-title').innerText = `Stok: ${village.name}`;
    renderStockTable(village);
    toggleModal('modal-stock', true);
}

function renderStockTable(village) {
    const tbody = document.querySelector('#stock-table tbody');
    tbody.innerHTML = '';
    
    if (village.products.length === 0) {
        document.getElementById('empty-stock-msg').style.display = 'block';
        return;
    }
    
    document.getElementById('empty-stock-msg').style.display = 'none';
    
    village.products.forEach(prod => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${prod.name}</td>
            <td><span style="background: rgba(255,255,255,0.1); padding: 2px 6px; border-radius: 4px; font-size: 11px;">${prod.category}</span></td>
            <td>Rp ${parseInt(prod.price).toLocaleString()}</td>
            <td>${prod.stock}</td>
            <td>
                <button onclick="deleteProduct(${prod.id})" class="btn-danger-sm">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function handleAddProduct(e) {
    e.preventDefault();
    if (!currentVillageId) return;
    
    const village = villages.find(v => v.id === currentVillageId);
    
    const name = document.getElementById('prod-name').value;
    const category = document.getElementById('prod-category').value;
    const price = document.getElementById('prod-price').value;
    const stock = document.getElementById('prod-stock').value;
    
    const newProduct = {
        id: Date.now(), // simple unique id
        name,
        category,
        price,
        stock: parseInt(stock)
    };
    
    village.products.push(newProduct);
    saveData();
    renderStockTable(village);
    
    // Update marker popup content to reflect new counts immediately (optional but good)
    const marker = markers[currentVillageId];
    marker.closePopup(); // Force close to refresh content next open, or we could rebuild content.
                         // For simplicity just unbinding/rebinding or just closing is enough.
                         // Let's actually update it:
    const popupContent = `
        <div style="min-width: 200px;">
            <h3 style="margin: 0 0 5px 0; font-size: 16px; color: #333;">${village.name}</h3>
            <p style="margin: 0 0 10px 0; font-size: 13px; color: #666;">${village.desc}</p>
            <div style="font-size: 12px; margin-bottom: 8px;">
                <strong>${calTotalStock(village)}</strong> produk items tersedia.
            </div>
            <button onclick="openStockManagement(${village.id})" 
                style="width: 100%; padding: 6px; background: #4f46e5; color: white; border: none; border-radius: 4px; cursor: pointer;">
                Kelola Stok
            </button>
        </div>
    `;
    marker.setPopupContent(popupContent);
    
    // Reset form
    e.target.reset();
}

window.deleteProduct = function(prodId) {
    if (!currentVillageId) return;
    if (!confirm('Hapus produk ini?')) return;
    
    const villageIndex = villages.findIndex(v => v.id === currentVillageId);
    const village = villages[villageIndex];
    
    village.products = village.products.filter(p => p.id !== prodId);
    
    saveData();
    renderStockTable(village);
    
    // Update marker popup
    const marker = markers[currentVillageId];
    const popupContent = `
        <div style="min-width: 200px;">
            <h3 style="margin: 0 0 5px 0; font-size: 16px; color: #333;">${village.name}</h3>
            <p style="margin: 0 0 10px 0; font-size: 13px; color: #666;">${village.desc}</p>
            <div style="font-size: 12px; margin-bottom: 8px;">
                <strong>${calTotalStock(village)}</strong> produk items tersedia.
            </div>
            <button onclick="openStockManagement(${village.id})" 
                style="width: 100%; padding: 6px; background: #4f46e5; color: white; border: none; border-radius: 4px; cursor: pointer;">
                Kelola Stok
            </button>
        </div>
    `;
    marker.setPopupContent(popupContent);
}

// --- UI Helpers ---

function toggleModal(modalId, show) {
    const el = document.getElementById(modalId);
    if (show) el.classList.remove('hidden');
    else el.classList.add('hidden');
}

function setAddMode(active) {
    isAddingMode = active;
    const btn = document.getElementById('btn-add-mode');
    const instruction = document.getElementById('add-mode-instruction');
    const mapContainer = document.getElementById('map');
    
    if (active) {
        btn.style.display = 'none';
        instruction.style.display = 'flex';
        mapContainer.style.cursor = 'crosshair';
    } else {
        btn.style.display = 'flex';
        instruction.style.display = 'none';
        mapContainer.style.cursor = 'grab';
    }
}

function updateDashboard() {
    const totalVillages = villages.length;
    const totalProducts = villages.reduce((acc, v) => acc + v.products.length, 0); // count unique products or total stock items? 
                                                                                  // "jumlah produk yang terdaftar" = stored product entries.
    
    document.getElementById('total-villages').innerText = totalVillages;
    document.getElementById('total-products').innerText = totalProducts;
}

function calTotalStock(village) {
    // If we want sum of quantities:
    // return village.products.reduce((acc, p) => acc + p.stock, 0); 
    // If we want just count of types:
    return village.products.length;
}

function setupEventListeners() {
    // Buttons
    document.getElementById('btn-add-mode').addEventListener('click', () => setAddMode(true));
    document.getElementById('btn-cancel-add').addEventListener('click', () => setAddMode(false));
    
    // Modals Close
    document.querySelectorAll('.close-modal').forEach(btn => {
        btn.addEventListener('click', function() {
            const modal = this.closest('.modal');
            toggleModal(modal.id, false);
        });
    });
    
    // Forms
    document.getElementById('form-village').addEventListener('submit', handleAddVillage);
    document.getElementById('form-product').addEventListener('submit', handleAddProduct);
}
