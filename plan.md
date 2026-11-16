RoadLedger: Phase-by-Phase Plan
Fleet management app with an Admin panel and a Driver panel
Stack: Expo (React Native, Expo Router) + Node.js/Express + MongoDB (Mongoose) + JWT + REST with polling.
Each phase ends with a checkpoint you can test before moving on.
Phase 0: Setup 
Backend
• Create backend/ with npm init, then install express mongoose cors dotenv jsonwebtoken bcryptjs multer
• Create a MongoDB Atlas free cluster and connect with Mongoose
• Add a /api/health route
Mobile
• Create the Expo app and install expo-dev-client
• Build a development build and run it on a real phone
• Create services/api.ts (axios) pointing at your computer's LAN IP
Checkpoint: The phone app calls /api/health and shows the response.
Phase 1: Auth, Roles, Splash, Biometric (3 to 4 days)
Backend
• User model (name, phone, passwordHash, role, pushToken)
• POST /auth/login returning a JWT
• auth and role middleware (adminOnly, driverOnly)
• Seed one admin account
Mobile
• Splash screen with animated logo (Splash Screen)
• Login screen, with the token saved in expo-secure-store
• Root _layout.tsx that holds the splash until the token and role load, then redirects to (admin) or (driver)
• Empty admin tabs and driver tabs
• Biometric prompt before opening the admin Reports tab (Authentication)
Checkpoint: Admin login opens the admin panel, driver login opens the driver panel, and a wrong role can't open the other panel.
Phase 2: Drivers and Vehicles 
Backend
• Vehicle model and CRUD routes (admin only)
• POST /users (admin creates a driver with a temporary password)
Mobile (admin)
• Drivers tab: list drivers, and add a driver by picking from phone contacts (Contacts)
• Share the login details with the driver (Share, Clipboard)
• Vehicles tab: add and edit vehicles with number, model, average km per litre, and service and insurance dates
• Driver profile: license photo upload (Camera)
Checkpoint: The admin adds a driver from contacts, and that driver can log in from a second phone.
Phase 3: Trips and the State Machine 
• Trip model (from, to, driver, vehicle, freight, advance, driverPay, status)
• POST /trips (admin assigns)
• PATCH /trips/:id/status with enforced transitions: assigned → accepted → in_progress → arrived_drop → completed → settled, plus rejected
• GET /trips/mine (driver) and GET /trips (admin)
Mobile
• Admin: Create Trip screen and Trips list (a nested stack inside the Trips tab)
• Driver: My Trip screen with Accept or Reject, Start, Arrived, and Complete buttons
• Vehicle condition-check photos required before accepting (Camera)
• Proof-of-delivery photo required before completing (Camera)
• Photo upload with multer, compressing images to quality 0.5 first
• Shared trip/[id] detail screen with a status timeline
Checkpoint: The admin assigns a trip, the driver accepts it with photos and moves it through to completed, and an invalid jump is rejected.
Phase 4: Live Tracking with Polling 
Backend
• POST /trips/:id/location (updates currentLocation)
• RoutePoint collection for breadcrumbs, saved every 30 to 60 seconds or 200 m, with a 2dsphere index
• GET /trips/active returning only the fields the map needs
• Distance calculation with a Haversine helper, updating distanceKm
Mobile
• Driver: send location every 15 seconds while in_progress, then upgrade to background location with expo-task-manager and a foreground-service notification (Location)
• Admin dashboard: usePolling every 8 seconds with a live map and markers (Location)
• Geofence at the drop point that auto-sets arrived_drop (Location)
• Route simulator switch that feeds fake coordinates along a path, for demos
Checkpoint: Walking with the driver phone moves the marker on the admin phone, and the simulator does the same from your desk.
Phase 5: Expenses, Wallet, and Fraud Checks 
Backend
• Expense model (type, amount, paymentMode, receiptUrl, lat, lng, accuracy)
• POST /trips/:id/expenses with receipt upload
• Wallet: advance - sum(cash_advance expenses)
• Fraud checks:
    ◦ Off-route bill: a MongoDB $near query against the trip's route points, flagging a receipt far from the route, with low-accuracy GPS marked "low confidence"
    ◦ Mileage: compare total fuel claimed to distanceKm / vehicle.avgKmPerL, raising a soft alert only
Mobile
• Driver: Add Expense modal with receipt camera and auto location tag (Camera, Location)
• Driver: advance balance card and expense list
• Admin: Alerts feed on the dashboard with a bell badge
• Copy trip or vehicle IDs with one tap (Clipboard)
Checkpoint: A normal petrol bill is accepted, a bill captured far from the route is flagged, and the wallet balance drops correctly.
Phase 6: Settlement, Reports, Notifications, Polish 
Backend
• GET /reports/trip/:id (admin only): profit = freight - expenses - driverPay
• Monthly report endpoint (distance, expenses by category, on-time rate)
• Push notifications through Expo's push API on key events: new trip, accepted, bill flagged, arrived, service due (Notifications)
Mobile
• Admin: Reports tab (biometric locked) with trip profit, settlement sheet, and a driver leaderboard
• Share the settlement sheet as text or PDF (Share)
• Driver: History tab and earnings summary
• Error states, loading states, and empty states
Checkpoint: Close a trip and see the correct profit, receive a push notification when a trip is assigned, and share the settlement.




mongodb+srv://parthkaretiyacg_db_user:<db_password>@cluster0.wgz2owp.mongodb.net/ 