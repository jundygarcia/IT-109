# Presentation guide

Login as resident, open Resident dashboard, create a report with a photo, select GPS or map location, save, filter and edit it. Login as admin, open Dumping reports and change status. Return as resident and show history and blocked editing. Add segregation record and show totals. Open schedules and join a cleanup if available. Restart server and confirm persistence. Use Postman to show unauthorized and invalid requests.

## Possible questions

1. **What is EcoSync?**
   A shared waste management system.

2. **What is my module?**
   Resident reports, segregation, maps and dashboard.

3. **Where are routes?**
   backend/routes/residentRoutes.js.

4. **Where is the frontend?**
   resident.html, resident.css and resident.js.

5. **What is CRUD?**
   Create, read, update and delete records.

6. **What is Express?**
   The server framework that matches HTTP requests to handlers.

7. **What is a controller?**
   A handler that validates requests and runs database operations; new handlers are in residentRoutes.js.

8. **What is PostgreSQL?**
   The database that stores records permanently.

9. **What is a foreign key?**
   A reference to another table, such as user_id to users.id.

10. **What is JWT?**
   A signed login token sent in the Authorization header.

11. **How is role checked?**
   Existing verifyToken loads the current user from the database; requireRole checks role.

12. **How is ownership checked?**
   SQL compares user_id with req.user.id.

13. **Can residents set status?**
   No, PATCH status requires admin.

14. **Why only Pending edits?**
   To protect official processing.

15. **What is a transaction?**
   A group of database operations committed or rolled back together.

16. **Why row locks?**
   To prevent concurrent updates from bypassing status checks.

17. **What is GPS?**
   Browser geolocation returns latitude and longitude with permission.

18. **What if GPS fails?**
   Click the map or type coordinates manually.

19. **What is Leaflet?**
   A JavaScript map library.

20. **What is OpenStreetMap?**
   The source of map tiles.

21. **What is geocoding?**
   Converting an address to coordinates.

22. **What is reverse geocoding?**
   Converting coordinates to a readable address.

23. **What is Nominatim?**
   The external geocoding service used by the backend.

24. **Why cache requests?**
   To reduce repeated requests to the external service.

25. **How is a photo uploaded?**
   FileReader creates a data URL, then fetch sends JSON.

26. **Where is the photo stored?**
   backend/uploads; the generated filename is stored in PostgreSQL.

27. **How is photo access protected?**
   The photo endpoint checks role and ownership before sending bytes.

28. **How is SQL injection prevented?**
   SQL values use numbered placeholders, not string concatenation.

29. **How is XSS reduced?**
   The frontend renders user text with textContent.

30. **What is Postman?**
   A tool for sending and testing HTTP requests.

31. **How is compliance calculated?**
   The resident selects compliance; summary counts Compliant records divided by total.

32. **What happens on restart?**
   PostgreSQL and upload files remain; in-memory geocoding cache resets.

33. **How are schedules integrated?**
   A read-only query joins schedules and tracking to the resident barangay.

34. **How are cleanups integrated?**
   Existing cleanup event and signup APIs are called.

35. **What has not been verified?**
   Live database, browser, external maps and regression tests need local execution.