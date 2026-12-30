// Places many people go to, suggested before and while typing. Positions from OneMap.
export const POPULAR = [
  ['Changi Airport Terminal 3', '65 Airport Boulevard', 1.35663, 103.98656],
  ['VivoCity', '1 HarbourFront Walk', 1.26429, 103.8223],
  ['Marina Bay Sands', '1 Bayfront Avenue', 1.28345, 103.86081],
  ['Gardens by the Bay', '18 Marina Gardens Drive', 1.28459, 103.86466],
  ['ION Orchard', '2 Orchard Turn', 1.30398, 103.83203],
  ['Bugis Junction', '200 Victoria Street', 1.29911, 103.85541],
  ['Jewel Changi Airport', '78 Airport Boulevard', 1.36034, 103.98908],
  ['Jem', '50 Jurong Gateway Road', 1.33329, 103.74328],
  ['Singapore General Hospital', '1 Hospital Crescent', 1.27964, 103.83554],
  ['Woodlands Checkpoint', '21 Woodlands Crossing', 1.44642, 103.76992],
  ['Universal Studios Singapore', '30 Sentosa Gateway', 1.25612, 103.82254],
  ['Mustafa Centre', '145 Syed Alwi Road', 1.31011, 103.85529],
  ['Singapore Zoo', '80 Mandai Lake Road', 1.40559, 103.7896],
  ['Suntec City', 'Temasek Boulevard', 1.29547, 103.85859],
].map(([name, detail, lat, lng]) => ({ name, detail, lat, lng }))
