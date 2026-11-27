import express from 'express';
import cors from 'cors';

const app = express();
const PORT = 5000;

app.use(cors());
app.use(express.json());

// Facility GPS Metadata (Bengaluru Smart Parking Hubs)
const facilities = [
  {
    id: 'HUB-JPN',
    name: 'JP Nagar 8th Phase Smart Deck',
    address: '80 Feet Rd, JP Nagar 8th Phase, Bengaluru, Karnataka 560083',
    lat: 12.8794,
    lng: 77.5772,
    entryGate: 'Gate A - North Ramp (BLE-N01)'
  },
  {
    id: 'HUB-DSATM',
    name: 'Kanakapura Road Tech Park Hub',
    address: 'Udayapura, Kanakapura Main Rd, Bengaluru, Karnataka 560082',
    lat: 12.8256,
    lng: 77.5144,
    entryGate: 'Gate B - EV Plaza (BLE-S03)'
  }
];

// Hourly tariffs (INR) by bay category
const HOURLY_RATES = {
  EV_FAST: 80,      // Includes Level-2/DC fast charger access
  STANDARD: 50,
  ACCESSIBLE: 40,
  TWO_WHEELER: 25
};

const RESERVATION_DEPOSIT = 20; // ₹20 upfront lock fee (deducted from final exit bill)

let parkingSlots = [
  { id: 'B1-A01', facilityId: 'HUB-JPN', level: 'B1', zone: 'North Wing', type: 'EV_FAST', hourlyRate: 80, status: 'AVAILABLE', bleBeaconId: 'BLE-N01', rttDistanceM: 14.2, reservedBy: null, reservedAt: null, depositPaid: 0, paymentMethod: null },
  { id: 'B1-A02', facilityId: 'HUB-JPN', level: 'B1', zone: 'North Wing', type: 'EV_FAST', hourlyRate: 80, status: 'OCCUPIED', bleBeaconId: 'BLE-N02', rttDistanceM: 18.5, reservedBy: 'KA-05-MJ-4821', reservedAt: Date.now() - 2 * 3600 * 1000, depositPaid: 20, paymentMethod: 'UPI' },
  { id: 'B1-A03', facilityId: 'HUB-JPN', level: 'B1', zone: 'North Wing', type: 'STANDARD', hourlyRate: 50, status: 'AVAILABLE', bleBeaconId: 'BLE-N03', rttDistanceM: 22.0, reservedBy: null, reservedAt: null, depositPaid: 0, paymentMethod: null },
  { id: 'B1-A04', facilityId: 'HUB-JPN', level: 'B1', zone: 'North Wing', type: 'ACCESSIBLE', hourlyRate: 40, status: 'AVAILABLE', bleBeaconId: 'BLE-N04', rttDistanceM: 9.8, reservedBy: null, reservedAt: null, depositPaid: 0, paymentMethod: null },
  { id: 'B1-B01', facilityId: 'HUB-JPN', level: 'B1', zone: 'South Wing', type: 'STANDARD', hourlyRate: 50, status: 'OCCUPIED', bleBeaconId: 'BLE-S01', rttDistanceM: 35.4, reservedBy: 'KA-01-EQ-1109', reservedAt: Date.now() - 1.5 * 3600 * 1000, depositPaid: 20, paymentMethod: 'FASTag' },
  { id: 'B1-B02', facilityId: 'HUB-JPN', level: 'B1', zone: 'South Wing', type: 'STANDARD', hourlyRate: 50, status: 'AVAILABLE', bleBeaconId: 'BLE-S02', rttDistanceM: 39.1, reservedBy: null, reservedAt: null, depositPaid: 0, paymentMethod: null },
  { id: 'B2-C01', facilityId: 'HUB-DSATM', level: 'B2', zone: 'East Hub', type: 'EV_FAST', hourlyRate: 80, status: 'AVAILABLE', bleBeaconId: 'BLE-E01', rttDistanceM: 28.4, reservedBy: null, reservedAt: null, depositPaid: 0, paymentMethod: null },
  { id: 'B2-C02', facilityId: 'HUB-DSATM', level: 'B2', zone: 'East Hub', type: 'STANDARD', hourlyRate: 50, status: 'AVAILABLE', bleBeaconId: 'BLE-E02', rttDistanceM: 33.7, reservedBy: null, reservedAt: null, depositPaid: 0, paymentMethod: null },
  { id: 'B2-C03', facilityId: 'HUB-DSATM', level: 'B2', zone: 'East Hub', type: 'TWO_WHEELER', hourlyRate: 25, status: 'AVAILABLE', bleBeaconId: 'BLE-E03', rttDistanceM: 15.0, reservedBy: null, reservedAt: null, depositPaid: 0, paymentMethod: null }
];

let completedReceipts = [];

let sdgMetrics = {
  totalGuidedSessions: 142,
  cruisingKmSaved: 184.6,
  co2PreventedKg: 42.4,
  totalRevenueInr: 4860
};

function calculateDistanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return +(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2);
}

// Compute live bill preview for an active session
function computeBillDetails(slot) {
  const startTime = slot.reservedAt || Date.now();
  const elapsedMs = Math.max(Date.now() - startTime, 60 * 1000); // minimum 1 min
  const elapsedHoursRaw = elapsedMs / (1000 * 3600);
  // Minimum 1 hour billing block, rounded up to nearest 0.5 hr
  const billedHours = Math.max(1, Math.ceil(elapsedHoursRaw * 2) / 2);
  const hourlyRate = HOURLY_RATES[slot.type] || 50;
  const baseParkingFee = +(billedHours * hourlyRate).toFixed(2);
  const gstAmount = +(baseParkingFee * 0.18).toFixed(2); // 18% GST
  const grossTotal = +(baseParkingFee + gstAmount).toFixed(2);
  const depositCredited = slot.depositPaid || 0;
  const balanceDue = +Math.max(0, grossTotal - depositCredited).toFixed(2);

  return {
    slotId: slot.id,
    vehicleNumber: slot.reservedBy,
    bayType: slot.type,
    checkInTime: new Date(startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    checkOutTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    durationMinutes: Math.max(1, Math.round(elapsedMs / 60000)),
    billedHours,
    hourlyRate,
    baseParkingFee,
    gstAmount,
    grossTotal,
    depositCredited,
    balanceDue
  };
}

// GET all facilities, slots, and GPS distances
app.get('/api/slots', (req, res) => {
  const userLat = parseFloat(req.query.lat);
  const userLng = parseFloat(req.query.lng);

  const enrichedFacilities = facilities.map((hub) => {
    const hubSlots = parkingSlots.filter((s) => s.facilityId === hub.id);
    const availableCount = hubSlots.filter((s) => s.status === 'AVAILABLE').length;
    const distanceKm =
      !isNaN(userLat) && !isNaN(userLng)
        ? calculateDistanceKm(userLat, userLng, hub.lat, hub.lng)
        : null;

    const googleMapsNavUrl =
      !isNaN(userLat) && !isNaN(userLng)
        ? `https://www.google.com/maps/dir/?api=1&origin=${userLat},${userLng}&destination=${hub.lat},${hub.lng}&travelmode=driving`
        : `https://www.google.com/maps/search/?api=1&query=${hub.lat},${hub.lng}`;

    return {
      ...hub,
      availableCount,
      totalCount: hubSlots.length,
      distanceKm,
      googleMapsNavUrl
    };
  });

  res.json({
    facilities: enrichedFacilities,
    slots: parkingSlots,
    sdgMetrics,
    recentReceipts: completedReceipts.slice(0, 5)
  });
});

// POST reserve a specific bay WITH upfront deposit payment
app.post('/api/slots/:id/reserve', (req, res) => {
  const { id } = req.params;
  const { vehicleNumber, paymentMethod, paymentRef, userLat, userLng } = req.body;

  if (!vehicleNumber || !vehicleNumber.trim()) {
    return res.status(400).json({ error: 'Vehicle registration number is required.' });
  }
  if (!paymentMethod) {
    return res.status(400).json({ error: 'Please select a payment method to pay the ₹20 reservation deposit.' });
  }

  const slot = parkingSlots.find((s) => s.id === id);
  if (!slot) return res.status(404).json({ error: 'Parking bay not found.' });
  if (slot.status !== 'AVAILABLE') {
    return res.status(409).json({ error: `Bay ${id} is currently ${slot.status}.` });
  }

  const hub = facilities.find((f) => f.id === slot.facilityId);
  const bookingTxnId = `TXN-RES-${Math.floor(100000 + Math.random() * 900000)}`;

  slot.status = 'RESERVED';
  slot.reservedBy = vehicleNumber.trim().toUpperCase();
  slot.reservedAt = Date.now();
  slot.depositPaid = RESERVATION_DEPOSIT;
  slot.paymentMethod = paymentMethod;

  sdgMetrics.totalGuidedSessions += 1;
  sdgMetrics.cruisingKmSaved = +(sdgMetrics.cruisingKmSaved + 1.3).toFixed(1);
  sdgMetrics.co2PreventedKg = +(sdgMetrics.co2PreventedKg + 0.31).toFixed(2);
  sdgMetrics.totalRevenueInr += RESERVATION_DEPOSIT;

  const googleMapsUrl =
    userLat && userLng
      ? `https://www.google.com/maps/dir/?api=1&origin=${userLat},${userLng}&destination=${hub.lat},${hub.lng}&travelmode=driving`
      : `https://www.google.com/maps/search/?api=1&query=${hub.lat},${hub.lng}`;

  res.json({
    message: `Paid ₹${RESERVATION_DEPOSIT} via ${paymentMethod} (${bookingTxnId}). Bay ${id} locked!`,
    bookingTxnId,
    slot,
    hub,
    googleMapsUrl,
    sdgMetrics
  });
});

// GET exit bill preview before paying & releasing bay
app.get('/api/slots/:id/bill', (req, res) => {
  const slot = parkingSlots.find((s) => s.id === req.params.id);
  if (!slot) return res.status(404).json({ error: 'Parking bay not found.' });
  if (slot.status === 'AVAILABLE') {
    return res.status(400).json({ error: 'Bay is currently empty; no active bill.' });
  }

  const bill = computeBillDetails(slot);
  res.json({ bill });
});

// POST simulate +2 hours parked (useful for live demo exit billing)
app.post('/api/slots/:id/add-time', (req, res) => {
  const slot = parkingSlots.find((s) => s.id === req.params.id);
  if (!slot || slot.status === 'AVAILABLE') {
    return res.status(400).json({ error: 'No active vehicle in this bay.' });
  }
  slot.reservedAt = (slot.reservedAt || Date.now()) - 2 * 3600 * 1000;
  res.json({
    message: `Simulated +2 hours stay for Bay ${slot.id}.`,
    bill: computeBillDetails(slot)
  });
});

// POST pay final exit bill & open exit boom barrier (release bay)
app.post('/api/slots/:id/checkout', (req, res) => {
  const { exitPaymentMethod } = req.body;
  const slot = parkingSlots.find((s) => s.id === req.params.id);

  if (!slot) return res.status(404).json({ error: 'Parking bay not found.' });
  if (slot.status === 'AVAILABLE') {
    return res.status(400).json({ error: 'Bay is already vacant.' });
  }

  const bill = computeBillDetails(slot);
  const exitTxnId = `TXN-EXIT-${Math.floor(100000 + Math.random() * 900000)}`;

  const receipt = {
    receiptId: exitTxnId,
    ...bill,
    paymentMethod: exitPaymentMethod || 'UPI',
    paidAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  };

  completedReceipts.unshift(receipt);
  sdgMetrics.totalRevenueInr = +(sdgMetrics.totalRevenueInr + bill.balanceDue).toFixed(2);

  // Reset bay to AVAILABLE
  slot.status = 'AVAILABLE';
  slot.reservedBy = null;
  slot.reservedAt = null;
  slot.depositPaid = 0;
  slot.paymentMethod = null;

  res.json({
    message: `Exit payment of ₹${bill.balanceDue} settled via ${receipt.paymentMethod}. Exit gate opened for ${bill.vehicleNumber}!`,
    receipt,
    sdgMetrics
  });
});

// POST simulate IoT sensor fluctuation
app.post('/api/simulate-iot', (req, res) => {
  const unreserved = parkingSlots.filter((s) => s.status !== 'RESERVED');
  if (unreserved.length > 0) {
    const target = unreserved[Math.floor(Math.random() * unreserved.length)];
    if (target.status === 'AVAILABLE') {
      target.status = 'OCCUPIED';
      target.reservedBy = 'KA-05-IOT-901';
      target.reservedAt = Date.now() - 45 * 60 * 1000;
      target.depositPaid = 0;
    } else {
      target.status = 'AVAILABLE';
      target.reservedBy = null;
      target.reservedAt = null;
      target.depositPaid = 0;
    }
  }
  res.json({ slots: parkingSlots, sdgMetrics });
});

app.listen(PORT, () => {
  console.log(`GPS + Micro-Location + Billing Backend running at http://localhost:${PORT}`);
});