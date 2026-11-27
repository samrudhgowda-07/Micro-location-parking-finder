import React, { useEffect, useState } from 'react';
import {
  Car,
  Zap,
  Navigation,
  Leaf,
  Radio,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  Accessibility,
  Bike,
  MapPin,
  ExternalLink,
  Compass,
  CreditCard,
  Smartphone,
  ShieldCheck,
  Receipt,
  IndianRupee,
  FastForward
} from 'lucide-react';

const API_BASE = 'http://localhost:5000/api';

export default function App() {
  const [facilities, setFacilities] = useState([]);
  const [selectedHubId, setSelectedHubId] = useState('HUB-JPN');
  const [slots, setSlots] = useState([]);
  const [recentReceipts, setRecentReceipts] = useState([]);
  const [sdgMetrics, setSdgMetrics] = useState({
    totalGuidedSessions: 0,
    cruisingKmSaved: 0,
    co2PreventedKg: 0,
    totalRevenueInr: 0
  });

  // Live GPS State
  const [userGps, setUserGps] = useState(null);
  const [gpsStatus, setGpsStatus] = useState('Requesting browser GPS...');

  // Booking & Payment State
  const [filterType, setFilterType] = useState('ALL');
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [paymentRef, setPaymentRef] = useState('samrudh@okicici');

  // Exit Billing Modal State
  const [exitBill, setExitBill] = useState(null);
  const [exitPaymentMethod, setExitPaymentMethod] = useState('UPI');
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);

  const [activeNavUrl, setActiveNavUrl] = useState('');
  const [bannerMessage, setBannerMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(true);

  // 1. Track Live Browser GPS
  useEffect(() => {
    if (!('geolocation' in navigator)) {
      setGpsStatus('Geolocation not supported by browser.');
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setUserGps({
          lat: +pos.coords.latitude.toFixed(5),
          lng: +pos.coords.longitude.toFixed(5),
          accuracy: Math.round(pos.coords.accuracy)
        });
        setGpsStatus(`Live GPS Locked (±${Math.round(pos.coords.accuracy)}m)`);
      },
      () => {
        setGpsStatus('Browser GPS permission denied or unavailable.');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  const handleSimulateBengaluruGps = () => {
    setUserGps({ lat: 12.8912, lng: 77.5855, accuracy: 12 });
    setGpsStatus('Simulated GPS: JP Nagar 7th Phase, Bengaluru');
  };

  // 2. Fetch Backend Data
  const fetchParkingData = async () => {
    try {
      const query = userGps ? `?lat=${userGps.lat}&lng=${userGps.lng}` : '';
      const res = await fetch(`${API_BASE}/slots${query}`);
      if (!res.ok) throw new Error('Backend offline');
      const data = await res.json();
      setFacilities(data.facilities);
      setSlots(data.slots);
      setSdgMetrics(data.sdgMetrics);
      setRecentReceipts(data.recentReceipts || []);
      setErrorMsg('');
    } catch {
      setErrorMsg('Cannot connect to Backend API on port 5000. Start server.js first.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchParkingData();
    const interval = setInterval(fetchParkingData, 5000);
    return () => clearInterval(interval);
  }, [userGps]);

  const activeHub = facilities.find((f) => f.id === selectedHubId) || facilities[0];

  // Pay ₹20 Reservation Deposit & Lock Bay
  const handleReserveAndPay = async (e) => {
    e.preventDefault();
    if (!selectedSlot || !vehicleNumber.trim()) return;

    setIsProcessingPayment(true);
    try {
      const res = await fetch(`${API_BASE}/slots/${selectedSlot.id}/reserve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vehicleNumber,
          paymentMethod,
          paymentRef,
          userLat: userGps?.lat,
          userLng: userGps?.lng
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Reservation payment failed');
        return;
      }
      setBannerMessage(data.message);
      setActiveNavUrl(data.googleMapsUrl);
      setVehicleNumber('');
      setSelectedSlot(null);
      fetchParkingData();
    } catch {
      setErrorMsg('Network error while processing reservation deposit.');
    } finally {
      setIsProcessingPayment(false);
    }
  };

  // Open Exit Billing Modal for a Reserved/Occupied Bay
  const handleOpenExitBill = async (slotId) => {
    try {
      const res = await fetch(`${API_BASE}/slots/${slotId}/bill`);
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not fetch exit bill');
        return;
      }
      setExitBill(data.bill);
      setExitPaymentMethod('UPI');
    } catch {
      setErrorMsg('Failed to calculate exit bill.');
    }
  };

  // Simulate +2 hours stay inside Exit Modal
  const handleSimulateExtraHours = async () => {
    if (!exitBill) return;
    try {
      const res = await fetch(`${API_BASE}/slots/${exitBill.slotId}/add-time`, {
        method: 'POST'
      });
      const data = await res.json();
      if (res.ok) {
        setExitBill(data.bill);
      }
    } catch {
      setErrorMsg('Could not simulate extra parking hours.');
    }
  };

  // Settle Final Exit Bill & Open Boom Barrier
  const handleConfirmExitPayment = async () => {
    if (!exitBill) return;
    setIsProcessingPayment(true);
    try {
      const res = await fetch(`${API_BASE}/slots/${exitBill.slotId}/checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exitPaymentMethod })
      });
      const data = await res.json();
      if (res.ok) {
        setBannerMessage(data.message);
        setExitBill(null);
        fetchParkingData();
      } else {
        setErrorMsg(data.error || 'Checkout failed.');
      }
    } catch {
      setErrorMsg('Network error during exit checkout.');
    } finally {
      setIsProcessingPayment(false);
    }
  };

  const handleSimulateSensor = async () => {
    try {
      const res = await fetch(`${API_BASE}/simulate-iot`, { method: 'POST' });
      const data = await res.json();
      setSlots(data.slots);
      setBannerMessage('IoT Ultrasonic/Magnetic sensor packet refreshed.');
    } catch {
      setErrorMsg('Sensor simulation failed.');
    }
  };

  const hubSlots = slots
    .filter((s) => s.facilityId === selectedHubId)
    .filter((s) => (filterType === 'ALL' ? true : s.type === filterType));

  const getTypeIcon = (type) => {
    switch (type) {
      case 'EV_FAST':
        return <Zap className="w-4 h-4 text-amber-400" />;
      case 'ACCESSIBLE':
        return <Accessibility className="w-4 h-4 text-sky-400" />;
      case 'TWO_WHEELER':
        return <Bike className="w-4 h-4 text-purple-400" />;
      default:
        return <Car className="w-4 h-4 text-slate-300" />;
    }
  };

  const getStatusBadge = (status) => {
    if (status === 'AVAILABLE') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
          <CheckCircle2 className="w-3.5 h-3.5" /> Available
        </span>
      );
    }
    if (status === 'RESERVED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/15 text-amber-400 border border-amber-500/30">
          <Clock className="w-3.5 h-3.5" /> Reserved
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-500/15 text-rose-400 border border-rose-500/30">
        <XCircle className="w-3.5 h-3.5" /> Occupied
      </span>
    );
  };

  const mapEmbedUrl = activeHub
    ? `https://maps.google.com/maps?q=${activeHub.lat},${activeHub.lng}&z=16&output=embed`
    : '';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-6">
          <div>
            <div className="flex items-center gap-2 text-emerald-400 text-sm font-semibold tracking-wide uppercase">
              <Leaf className="w-4 h-4" /> UN SDG 11: Smart Parking, GPS & Automated Billing
            </div>
            <h1 className="text-2xl md:text-3xl font-bold text-white mt-1">
              Micro-Location Parking Finder
            </h1>
            <p className="text-slate-400 text-sm mt-1">
              Google Maps GPS + BLE/Wi-Fi RTT Bay Guidance + Instant Exit Checkout • DSATM CSE
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleSimulateBengaluruGps}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-sky-950/70 hover:bg-sky-900 border border-sky-700 text-sky-300 text-xs font-medium transition cursor-pointer"
            >
              <Compass className="w-4 h-4" />
              Simulate Bengaluru GPS
            </button>
            <button
              onClick={handleSimulateSensor}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium transition cursor-pointer"
            >
              <RefreshCw className="w-4 h-4 text-emerald-400" />
              Pulse IoT Sensors
            </button>
          </div>
        </header>

        {/* Live GPS Status Bar */}
        <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
          <div className="flex items-center gap-2.5">
            <MapPin className="w-5 h-5 text-sky-400 shrink-0" />
            <div>
              <span className="font-semibold text-white">Driver GPS Status: </span>
              <span className="text-sky-300">{gpsStatus}</span>
              {userGps && (
                <span className="ml-2 text-xs text-slate-400">
                  ({userGps.lat}, {userGps.lng})
                </span>
              )}
            </div>
          </div>

          {activeHub && (
            <a
              href={activeHub.googleMapsNavUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition w-fit"
            >
              Open Google Maps Route <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>

        {/* Alerts */}
        {errorMsg && (
          <div className="p-4 rounded-xl bg-rose-950/60 border border-rose-700 text-rose-200 text-sm flex justify-between items-center">
            <span>{errorMsg}</span>
            <button onClick={() => setErrorMsg('')} className="text-xs underline ml-4 cursor-pointer">
              Close
            </button>
          </div>
        )}
        {bannerMessage && (
          <div className="p-4 rounded-xl bg-emerald-950/60 border border-emerald-700 text-emerald-200 text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span>{bannerMessage}</span>
            <div className="flex items-center gap-3">
              {activeNavUrl && (
                <a
                  href={activeNavUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1 rounded bg-emerald-600 text-white text-xs font-semibold"
                >
                  Launch Turn-by-Turn <ExternalLink className="w-3 h-3" />
                </a>
              )}
              <button
                onClick={() => setBannerMessage('')}
                className="text-xs underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Google Maps Facility Selector + Live Map Frame */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
              1. Select Parking Hub (Google Maps GPS)
            </h2>
            {facilities.map((hub) => (
              <div
                key={hub.id}
                onClick={() => {
                  setSelectedHubId(hub.id);
                  setSelectedSlot(null);
                }}
                className={`p-4 rounded-2xl border transition cursor-pointer ${
                  selectedHubId === hub.id
                    ? 'bg-sky-950/30 border-sky-500'
                    : 'bg-slate-900 border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="flex justify-between items-start gap-2">
                  <h3 className="font-bold text-white text-base">{hub.name}</h3>
                  <span className="text-xs font-semibold px-2 py-1 rounded bg-emerald-500/15 text-emerald-400 shrink-0">
                    {hub.availableCount}/{hub.totalCount} Free
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1">{hub.address}</p>
                <div className="mt-3 pt-2.5 border-t border-slate-800 flex items-center justify-between text-xs">
                  <span className="text-sky-400 font-medium">
                    {hub.distanceKm !== null
                      ? `${hub.distanceKm} km from your GPS`
                      : 'Enable GPS for distance'}
                  </span>
                  <span className="text-slate-500">{hub.entryGate}</span>
                </div>
              </div>
            ))}

            {/* SDG 11 + Revenue Mini Summary */}
            <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 grid grid-cols-3 gap-2 text-center">
              <div>
                <p className="text-[10px] uppercase text-slate-400">Cruising Saved</p>
                <p className="text-base font-bold text-sky-400">{sdgMetrics.cruisingKmSaved} km</p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-slate-400">CO₂ Saved</p>
                <p className="text-base font-bold text-emerald-400">{sdgMetrics.co2PreventedKg} kg</p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-slate-400">Collected</p>
                <p className="text-base font-bold text-amber-400">₹{sdgMetrics.totalRevenueInr}</p>
              </div>
            </div>
          </div>

          {/* Interactive Google Maps Embed */}
          <div className="lg:col-span-2 rounded-2xl overflow-hidden border border-slate-800 bg-slate-900 min-h-[300px] flex flex-col">
            <div className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-xs text-slate-300">
              <span className="font-medium">
                Google Maps Live Pin: {activeHub?.name || 'Loading...'}
              </span>
              {activeHub && (
                <span className="text-slate-400">
                  Lat: {activeHub.lat}, Lng: {activeHub.lng}
                </span>
              )}
            </div>
            {mapEmbedUrl ? (
              <iframe
                title="Google Maps Parking Hub"
                src={mapEmbedUrl}
                className="w-full flex-1 min-h-[280px] border-0"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            ) : (
              <div className="flex-1 flex items-center justify-center text-slate-500 text-sm">
                Loading Google Maps frame...
              </div>
            )}
          </div>
        </section>

        {/* Indoor Micro-Location Bays + Payment Section */}
        <section className="space-y-4 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
              2. Indoor Micro-Location Bays & Tariff ({activeHub?.name})
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              {[
                { key: 'ALL', label: 'All Bays' },
                { key: 'EV_FAST', label: 'EV Fast (₹80/hr)' },
                { key: 'STANDARD', label: 'Standard (₹50/hr)' },
                { key: 'ACCESSIBLE', label: 'Accessible (₹40/hr)' },
                { key: 'TWO_WHEELER', label: '2-Wheeler (₹25/hr)' }
              ].map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setFilterType(tab.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                    filterType === tab.key
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Bays Grid */}
            <div className="lg:col-span-2 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {loading ? (
                  <p className="text-slate-400 text-sm">Loading indoor sensor grid...</p>
                ) : (
                  hubSlots.map((slot) => (
                    <div
                      key={slot.id}
                      onClick={() => slot.status === 'AVAILABLE' && setSelectedSlot(slot)}
                      className={`p-5 rounded-2xl border transition ${
                        selectedSlot?.id === slot.id
                          ? 'bg-emerald-950/30 border-emerald-500'
                          : 'bg-slate-900 border-slate-800 hover:border-slate-700'
                      } ${slot.status === 'AVAILABLE' ? 'cursor-pointer' : ''}`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-lg font-bold text-white">{slot.id}</span>
                          <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                            {slot.level} • {slot.zone}
                          </span>
                        </div>
                        {getStatusBadge(slot.status)}
                      </div>

                      <div className="mt-4 flex items-center justify-between text-xs text-slate-400">
                        <span className="flex items-center gap-1.5 font-medium text-slate-200">
                          {getTypeIcon(slot.type)} {slot.type.replace('_', ' ')} •{' '}
                          <span className="text-amber-400 font-semibold">₹{slot.hourlyRate}/hr</span>
                        </span>
                        <span className="flex items-center gap-1 text-sky-400">
                          <Navigation className="w-3.5 h-3.5" /> {slot.rttDistanceM}m
                        </span>
                      </div>

                      <div className="mt-3 pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs">
                        <span className="text-slate-500">Beacon: {slot.bleBeaconId}</span>
                        {slot.status !== 'AVAILABLE' ? (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenExitBill(slot.id);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 font-semibold cursor-pointer"
                          >
                            <Receipt className="w-3.5 h-3.5" /> Exit & Pay Bill ({slot.reservedBy})
                          </button>
                        ) : (
                          <span className="text-emerald-400 font-medium">₹20 Deposit Lock</span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Recent Exit Receipts Ledger */}
              {recentReceipts.length > 0 && (
                <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Receipt className="w-4 h-4 text-emerald-400" /> Recent Exit Gate Settlements
                  </h4>
                  <div className="divide-y divide-slate-800 text-xs">
                    {recentReceipts.map((r) => (
                      <div key={r.receiptId} className="py-2 flex flex-wrap justify-between gap-2">
                        <span className="text-slate-300">
                          <strong className="text-white">{r.vehicleNumber}</strong> (Bay {r.slotId} • {r.billedHours}h)
                        </span>
                        <span className="text-emerald-400 font-semibold">
                          Paid ₹{r.balanceDue} via {r.paymentMethod} • {r.receiptId}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Right Panel: Upfront Reservation Payment Checkout */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 h-fit space-y-4">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
                Reserve Bay & Pay Deposit
              </h3>

              {selectedSlot ? (
                <form onSubmit={handleReserveAndPay} className="space-y-4">
                  <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Selected Bay:</span>
                      <span className="font-bold text-white">
                        {selectedSlot.id} ({selectedSlot.type.replace('_', ' ')})
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Tariff Rate:</span>
                      <span className="text-amber-400 font-semibold">₹{selectedSlot.hourlyRate}/hour</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Indoor Guidance:</span>
                      <span className="text-sky-400">
                        {selectedSlot.rttDistanceM}m ({selectedSlot.bleBeaconId})
                      </span>
                    </div>
                    <div className="flex justify-between pt-2 mt-2 border-t border-slate-800 text-sm">
                      <span className="text-slate-300 font-medium">Upfront Lock Deposit:</span>
                      <span className="text-emerald-400 font-bold">₹20.00</span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      *₹20 deposit is automatically deducted from your final exit bill.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Vehicle Registration Number
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. KA-05-MN-2026"
                      value={vehicleNumber}
                      onChange={(e) => setVehicleNumber(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-sm focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  {/* Payment Method Selector */}
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Select Deposit Payment Method
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { id: 'UPI', label: 'UPI', icon: Smartphone },
                        { id: 'FASTag', label: 'FASTag', icon: Radio },
                        { id: 'Card', label: 'Card', icon: CreditCard }
                      ].map((method) => {
                        const Icon = method.icon;
                        return (
                          <button
                            type="button"
                            key={method.id}
                            onClick={() => {
                              setPaymentMethod(method.id);
                              if (method.id === 'UPI') setPaymentRef('samrudh@okicici');
                              if (method.id === 'FASTag') setPaymentRef('NETC-KA05-8821');
                              if (method.id === 'Card') setPaymentRef('•••• 4592');
                            }}
                            className={`py-2 px-2 rounded-lg border text-xs font-semibold flex flex-col items-center gap-1 transition cursor-pointer ${
                              paymentMethod === method.id
                                ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                                : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                            {method.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      {paymentMethod === 'UPI'
                        ? 'UPI ID'
                        : paymentMethod === 'FASTag'
                        ? 'FASTag Wallet / Tag ID'
                        : 'Card Last 4 Digits'}
                    </label>
                    <input
                      type="text"
                      required
                      value={paymentRef}
                      onChange={(e) => setPaymentRef(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white text-sm focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isProcessingPayment}
                    className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <IndianRupee className="w-4 h-4" />
                    {isProcessingPayment ? 'Processing...' : 'Pay ₹20 & Lock Bay'}
                  </button>
                </form>
              ) : (
                <div className="p-4 rounded-xl bg-slate-950/60 border border-dashed border-slate-800 text-center text-xs text-slate-400 space-y-2">
                  <p>
                    1. Click an <span className="text-emerald-400 font-medium">Available</span> bay to pay the ₹20 booking deposit & lock it.
                  </p>
                  <p>
                    2. Click <span className="text-amber-400 font-medium">Exit & Pay Bill</span> on any active bay to settle your total parking bill at exit.
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* EXIT BILLING & PAYMENT MODAL */}
      {exitBill && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <span className="text-xs uppercase font-bold text-amber-400 tracking-wider">
                  Exit Boom Barrier Checkout
                </span>
                <h3 className="text-xl font-bold text-white mt-0.5">
                  Total Parking Bill • Bay {exitBill.slotId}
                </h3>
              </div>
              <button
                onClick={() => setExitBill(null)}
                className="text-slate-400 hover:text-white text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Itemized Receipt Breakdown */}
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">Vehicle Number</span>
                <span className="font-bold text-white">{exitBill.vehicleNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Check-In → Exit Time</span>
                <span className="text-slate-200">
                  {exitBill.checkInTime} → {exitBill.checkOutTime}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">
                  Duration Billed ({exitBill.billedHours} hr @ ₹{exitBill.hourlyRate}/hr)
                </span>
                <button
                  type="button"
                  onClick={handleSimulateExtraHours}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-950 text-sky-300 border border-sky-700 hover:bg-sky-900 text-[11px] cursor-pointer"
                >
                  <FastForward className="w-3 h-3" /> +2 Hrs Demo
                </button>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-800">
                <span className="text-slate-300">Base Parking Fee</span>
                <span className="text-white font-medium">₹{exitBill.baseParkingFee.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">GST (18%)</span>
                <span className="text-slate-300">₹{exitBill.gstAmount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-emerald-400">
                <span>Less: Reservation Deposit Paid</span>
                <span>- ₹{exitBill.depositCredited.toFixed(2)}</span>
              </div>
              <div className="flex justify-between pt-2.5 border-t border-slate-800 text-base font-bold">
                <span className="text-white">Net Balance Payable</span>
                <span className="text-amber-400">₹{exitBill.balanceDue.toFixed(2)}</span>
              </div>
            </div>

            {/* Exit Payment Method */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Pay Exit Balance Via
              </label>
              <div className="grid grid-cols-3 gap-2">
                {['UPI', 'FASTag', 'Card'].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setExitPaymentMethod(m)}
                    className={`py-2 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                      exitPaymentMethod === m
                        ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                        : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={handleConfirmExitPayment}
              disabled={isProcessingPayment}
              className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm transition flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <IndianRupee className="w-4 h-4" />
              {isProcessingPayment
                ? 'Settling Bill...'
                : `Pay ₹${exitBill.balanceDue.toFixed(2)} & Open Exit Gate`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}