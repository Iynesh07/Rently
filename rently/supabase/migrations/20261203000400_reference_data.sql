-- Reference data required in every environment: launch geography, categories with attribute schemas, settings.

insert into public.localities (name, slug, pincodes, center, radius_km, is_enabled, launch_order) values
  ('Tambaram', 'tambaram', array['600045','600047','600059','600063','600073'], extensions.st_setsrid(extensions.st_makepoint(80.1000, 12.9249), 4326)::extensions.geography, 6, true, 1),
  ('Medavakkam', 'medavakkam', array['600100'], extensions.st_setsrid(extensions.st_makepoint(80.1923, 12.9171), 4326)::extensions.geography, 4, false, 2),
  ('Sholinganallur', 'sholinganallur', array['600119'], extensions.st_setsrid(extensions.st_makepoint(80.2279, 12.9010), 4326)::extensions.geography, 4, false, 3),
  ('Velachery', 'velachery', array['600042'], extensions.st_setsrid(extensions.st_makepoint(80.2180, 12.9815), 4326)::extensions.geography, 4, false, 4)
on conflict (slug) do nothing;

insert into public.platform_settings (key, value, description) values
  ('commission_percent', '10', 'Platform commission taken from the rental charge (owner receives the rest).'),
  ('service_fee_percent', '5', 'Service fee charged to the renter on top of the rental charge.'),
  ('require_listing_review', 'true', 'Listings go to admin moderation before they become public.'),
  ('max_open_requests_per_renter', '5', 'Maximum simultaneous REQUESTED bookings per renter.'),
  ('launch_message', '"Rently is currently available in selected Chennai neighbourhoods."', 'Shown when a location is outside the service area.'),
  ('risk_policy', '{
    "tiers": [
      {"id": "new", "label": "New account", "max_item_value_paise": 500000, "description": "Accounts without email + phone verification can rent items valued up to Rs 5,000."},
      {"id": "verified", "label": "Verified", "max_item_value_paise": 2500000, "description": "Email and phone verified accounts can rent items valued up to Rs 25,000."},
      {"id": "established", "label": "Established renter", "max_item_value_paise": 10000000, "description": "3+ completed rentals with an average renter rating of 4 or more."}
    ],
    "established_min_completed": 3,
    "established_min_rating": 4,
    "identity_required_above_paise": 2500000,
    "unresolved_dispute_requires_review": true
  }', 'Configurable rental eligibility rules. Decisions are explained to users and can be appealed.')
on conflict (key) do nothing;

insert into public.categories (name, slug, description, icon, is_active, requires_admin_enablement, regulatory_notes, pricing_units, cleaning_supported, high_value_threshold_paise, display_order, damage_policy, schema_definition) values
('Clothing', 'clothing', 'Occasion wear, ethnic wear, jackets and accessories.', 'shirt', true, false, null, '{day,week}', true, 1500000, 10,
 '{"wear_and_tear": "Light creasing and minor pilling are normal wear.", "deduction_cap_percent": 100}',
 '{"fields": [
  {"key": "product_type", "label": "Garment type", "type": "select", "options": ["Saree", "Lehenga", "Sherwani", "Suit", "Blazer", "Dress", "Kurta", "Jacket", "Other"], "required": true, "ai": "visual", "group": "Basics"},
  {"key": "brand", "label": "Brand", "type": "text", "required": false, "ai": "visual", "group": "Basics", "question": "What brand is printed on the label?"},
  {"key": "label_size", "label": "Labelled size", "type": "text", "required": true, "ai": "never", "group": "Fit", "question": "What size is printed on the garment label?"},
  {"key": "chest_cm", "label": "Chest", "type": "number", "unit": "cm", "required": false, "ai": "never", "group": "Fit", "question": "Measure the chest flat, armpit to armpit, and double it."},
  {"key": "waist_cm", "label": "Waist", "type": "number", "unit": "cm", "required": false, "ai": "never", "group": "Fit"},
  {"key": "length_cm", "label": "Length", "type": "number", "unit": "cm", "required": false, "ai": "never", "group": "Fit"},
  {"key": "fit", "label": "Fit", "type": "select", "options": ["Slim", "Regular", "Relaxed", "Oversized"], "required": false, "ai": "never", "group": "Fit"},
  {"key": "material", "label": "Material", "type": "text", "required": false, "ai": "never", "group": "Details", "question": "What material does the care label list?"},
  {"key": "colour", "label": "Colour", "type": "text", "required": true, "ai": "visual", "group": "Details"},
  {"key": "stains_or_tears", "label": "Existing stains or tears", "type": "textarea", "required": true, "ai": "never", "group": "Condition", "question": "Describe any stains, tears, loose threads or missing embellishments."},
  {"key": "cleaning_status", "label": "Cleaning status", "type": "select", "options": ["Dry-cleaned after last use", "Washed after last use", "Not cleaned yet"], "required": true, "ai": "never", "group": "Condition"},
  {"key": "included_accessories", "label": "Included accessories", "type": "text", "required": false, "ai": "visual", "group": "Details"}
 ]}'),
('Motorcycle riding gear', 'motorcycle_riding_gear', 'Jackets, helmets, gloves, boots and armour.', 'shield', true, false,
 'Protective gear is rented as-is. Rently does not certify safety; owners must disclose accident history.', '{day,week}', true, 2500000, 20,
 '{"wear_and_tear": "Scuffs on outer shell from normal riding are wear.", "accident_note": "Any crash impact must be reported by the renter."}',
 '{"fields": [
  {"key": "product_type", "label": "Gear type", "type": "select", "options": ["Riding jacket", "Riding pants", "Helmet", "Gloves", "Boots", "Back protector", "Other"], "required": true, "ai": "visual", "group": "Basics"},
  {"key": "brand", "label": "Brand", "type": "text", "required": true, "ai": "visual", "group": "Basics", "question": "Which brand made this gear? Check the label or logo."},
  {"key": "model", "label": "Model", "type": "text", "required": false, "ai": "never", "group": "Basics", "question": "What is the model name on the label or receipt?"},
  {"key": "colour", "label": "Colour", "type": "text", "required": false, "ai": "visual", "group": "Basics"},
  {"key": "label_size", "label": "Labelled size", "type": "text", "required": true, "ai": "never", "group": "Fit", "question": "What size is printed on the label?"},
  {"key": "chest_measurement_cm", "label": "Chest measurement", "type": "number", "unit": "cm", "required": false, "ai": "never", "group": "Fit", "question": "Chest measurement in cm (laid flat, armpit to armpit, doubled)."},
  {"key": "shoulder_measurement_cm", "label": "Shoulder measurement", "type": "number", "unit": "cm", "required": false, "ai": "never", "group": "Fit"},
  {"key": "sleeve_length_cm", "label": "Sleeve length", "type": "number", "unit": "cm", "required": false, "ai": "never", "group": "Fit"},
  {"key": "jacket_length_cm", "label": "Length", "type": "number", "unit": "cm", "required": false, "ai": "never", "group": "Fit"},
  {"key": "armour_included", "label": "Armour included", "type": "boolean", "required": true, "ai": "never", "group": "Protection", "question": "Is removable or built-in armour included?"},
  {"key": "armour_locations", "label": "Armour locations", "type": "multiselect", "options": ["Shoulders", "Elbows", "Back", "Chest", "Hips", "Knees"], "required": false, "ai": "never", "group": "Protection"},
  {"key": "armour_condition", "label": "Armour condition", "type": "select", "options": ["Like new", "Good", "Worn", "Damaged"], "required": true, "ai": "never", "group": "Protection", "question": "What condition is the armour in?"},
  {"key": "protective_certifications", "label": "Documented certifications", "type": "text", "required": false, "ai": "never", "group": "Protection", "question": "Any certification printed on the label (e.g. EN 17092, CE level)? Leave blank if unsure."},
  {"key": "accident_history", "label": "Accident history", "type": "textarea", "required": true, "ai": "never", "group": "Condition", "question": "Has this gear been through a crash or impact? Describe, or write None."},
  {"key": "zipper_condition", "label": "Zipper condition", "type": "select", "options": ["Fully working", "Stiff", "Partly broken"], "required": false, "ai": "never", "group": "Condition"},
  {"key": "existing_tears", "label": "Existing tears or abrasion", "type": "textarea", "required": true, "ai": "never", "group": "Condition"},
  {"key": "cleaning_history", "label": "Cleaning history", "type": "text", "required": false, "ai": "never", "group": "Condition"}
 ]}'),
('Motorcycles', 'motorcycles', 'Two-wheelers. Disabled until licensing, insurance and safety rules are configured.', 'bike', false, true,
 'Requires admin review of applicable Motor Vehicles Act permits, commercial rental licensing, insurance and renter licence checks before enabling.', '{day,week}', false, 10000000, 90,
 '{"note": "Not active."}',
 '{"fields": [
  {"key": "model", "label": "Model", "type": "text", "required": true, "ai": "visual", "group": "Vehicle"},
  {"key": "manufacturing_year", "label": "Manufacturing year", "type": "number", "required": true, "ai": "never", "group": "Vehicle"},
  {"key": "registration_number", "label": "Registration number", "type": "text", "required": true, "ai": "never", "group": "Documents", "visibility": "private"},
  {"key": "insurance_valid_until", "label": "Insurance valid until", "type": "date", "required": true, "ai": "never", "group": "Documents", "visibility": "private"},
  {"key": "permit_details", "label": "Fitness / permit information", "type": "textarea", "required": true, "ai": "never", "group": "Documents", "visibility": "private"},
  {"key": "last_service_date", "label": "Last service date", "type": "date", "required": true, "ai": "never", "group": "Maintenance"},
  {"key": "service_history", "label": "Service history", "type": "textarea", "required": false, "ai": "never", "group": "Maintenance"},
  {"key": "odometer_km", "label": "Odometer reading", "type": "number", "unit": "km", "required": true, "ai": "never", "group": "Maintenance"},
  {"key": "tyre_condition", "label": "Tyre condition", "type": "select", "options": ["New", "Good", "Needs replacement"], "required": true, "ai": "never", "group": "Condition"},
  {"key": "brake_condition", "label": "Brake condition", "type": "select", "options": ["Good", "Needs service"], "required": true, "ai": "never", "group": "Condition"},
  {"key": "existing_damage", "label": "Existing damage", "type": "textarea", "required": true, "ai": "never", "group": "Condition"}
 ]}'),
('Bicycles', 'bicycles', 'City, road, mountain and kids bikes.', 'bike', true, false, null, '{hour,day,week}', false, 2500000, 30,
 '{"wear_and_tear": "Normal brake pad and chain wear is expected."}',
 '{"fields": [
  {"key": "brand", "label": "Brand", "type": "text", "required": true, "ai": "visual", "group": "Basics"},
  {"key": "model", "label": "Model", "type": "text", "required": false, "ai": "visual", "group": "Basics"},
  {"key": "frame_size", "label": "Frame size", "type": "text", "required": true, "ai": "never", "group": "Fit", "question": "What frame size is printed on the frame (e.g. M, 17 in, 54 cm)?"},
  {"key": "wheel_size", "label": "Wheel size", "type": "select", "options": ["16 in", "20 in", "24 in", "26 in", "27.5 in", "29 in", "700c"], "required": true, "ai": "never", "group": "Fit"},
  {"key": "gear_system", "label": "Gear system", "type": "text", "required": false, "ai": "visual", "group": "Components"},
  {"key": "brake_type", "label": "Brake type", "type": "select", "options": ["Rim", "Mechanical disc", "Hydraulic disc", "Coaster"], "required": true, "ai": "visual", "group": "Components"},
  {"key": "tyre_condition", "label": "Tyre condition", "type": "select", "options": ["New", "Good", "Worn"], "required": true, "ai": "never", "group": "Condition"},
  {"key": "existing_damage", "label": "Existing damage", "type": "textarea", "required": true, "ai": "never", "group": "Condition"},
  {"key": "accessories", "label": "Accessories", "type": "text", "required": false, "ai": "visual", "group": "Components", "question": "Lock, lights, helmet or bottle cage included?"}
 ]}'),
('Cameras', 'cameras', 'Bodies, lenses, action cams and accessories.', 'camera', true, false, null, '{day,week}', false, 2500000, 40,
 '{"wear_and_tear": "Light marks on body edges are normal wear.", "sensor_note": "Sensor scratches or fungus are not wear."}',
 '{"fields": [
  {"key": "brand", "label": "Brand", "type": "text", "required": true, "ai": "visual", "group": "Basics"},
  {"key": "model", "label": "Model", "type": "text", "required": true, "ai": "visual", "group": "Basics", "question": "Which exact model is it? Check the body or menu."},
  {"key": "lens", "label": "Lens", "type": "text", "required": false, "ai": "visual", "group": "Kit"},
  {"key": "sensor", "label": "Sensor details", "type": "text", "required": false, "ai": "never", "group": "Specs"},
  {"key": "accessories", "label": "Accessories", "type": "text", "required": false, "ai": "visual", "group": "Kit"},
  {"key": "battery_condition", "label": "Battery condition", "type": "select", "options": ["Excellent", "Good", "Fair", "Weak"], "required": true, "ai": "never", "group": "Condition"},
  {"key": "working_condition", "label": "Working condition", "type": "select", "options": ["Fully working", "Minor issues"], "required": true, "ai": "never", "group": "Condition"},
  {"key": "shutter_count", "label": "Shutter count", "type": "number", "required": false, "ai": "never", "group": "Specs", "question": "Shutter count if you know it (leave blank otherwise)."},
  {"key": "existing_damage", "label": "Existing damage", "type": "textarea", "required": true, "ai": "never", "group": "Condition"}
 ]}'),
('Laptops', 'laptops', 'Laptops for work, study and events.', 'laptop', true, false, null, '{day,week,month}', false, 2500000, 50,
 '{"data_note": "Owner must wipe personal data before handover; renter must not install unlicensed software."}',
 '{"fields": [
  {"key": "brand", "label": "Brand", "type": "text", "required": true, "ai": "visual", "group": "Basics"},
  {"key": "model", "label": "Model", "type": "text", "required": true, "ai": "never", "group": "Basics", "question": "What model is on the sticker underneath or in system settings?"},
  {"key": "processor", "label": "Processor", "type": "text", "required": true, "ai": "never", "group": "Specs"},
  {"key": "ram_gb", "label": "RAM", "type": "number", "unit": "GB", "required": true, "ai": "never", "group": "Specs"},
  {"key": "storage_gb", "label": "Storage", "type": "number", "unit": "GB", "required": true, "ai": "never", "group": "Specs"},
  {"key": "operating_system", "label": "Operating system", "type": "text", "required": true, "ai": "never", "group": "Specs"},
  {"key": "battery_condition", "label": "Battery condition", "type": "select", "options": ["Excellent", "Good", "Fair", "Needs charger always"], "required": true, "ai": "never", "group": "Condition"},
  {"key": "charger_included", "label": "Charger included", "type": "boolean", "required": true, "ai": "never", "group": "Kit"},
  {"key": "screen_condition", "label": "Screen condition", "type": "select", "options": ["Flawless", "Minor scratches", "Visible marks", "Dead pixels"], "required": true, "ai": "never", "group": "Condition"},
  {"key": "existing_damage", "label": "Existing damage", "type": "textarea", "required": true, "ai": "never", "group": "Condition"}
 ]}'),
('Books', 'books', 'Textbooks, exam prep and reading.', 'book-open', true, false, null, '{week,month}', false, 500000, 60,
 '{"wear_and_tear": "Light spine creasing is normal wear."}',
 '{"fields": [
  {"key": "title", "label": "Title", "type": "text", "required": true, "ai": "visual", "group": "Book"},
  {"key": "author", "label": "Author", "type": "text", "required": true, "ai": "visual", "group": "Book"},
  {"key": "edition", "label": "Edition", "type": "text", "required": false, "ai": "visual", "group": "Book"},
  {"key": "publisher", "label": "Publisher", "type": "text", "required": false, "ai": "visual", "group": "Book"},
  {"key": "language", "label": "Language", "type": "select", "options": ["English", "Tamil", "Hindi", "Other"], "required": true, "ai": "visual", "group": "Book"},
  {"key": "isbn", "label": "ISBN", "type": "text", "required": false, "ai": "never", "group": "Book", "question": "ISBN from the back cover or copyright page."},
  {"key": "writing_or_highlighting", "label": "Writing or highlighting", "type": "select", "options": ["None", "Light", "Heavy"], "required": true, "ai": "never", "group": "Condition"},
  {"key": "missing_pages", "label": "Missing pages", "type": "boolean", "required": true, "ai": "never", "group": "Condition"}
 ]}'),
('Tools', 'tools', 'Power tools, ladders, garden and DIY equipment.', 'wrench', true, false,
 'Renters are responsible for safe operation. Owners must disclose any safety defects.', '{hour,day,week}', false, 2500000, 70,
 '{"wear_and_tear": "Consumables (bits, blades) wear with use."}',
 '{"fields": [
  {"key": "tool_category", "label": "Tool category", "type": "select", "options": ["Drill", "Saw", "Sander", "Ladder", "Pressure washer", "Garden", "Hand tools", "Other"], "required": true, "ai": "visual", "group": "Basics"},
  {"key": "brand", "label": "Brand", "type": "text", "required": true, "ai": "visual", "group": "Basics"},
  {"key": "model", "label": "Model", "type": "text", "required": false, "ai": "never", "group": "Basics"},
  {"key": "power_source", "label": "Power source", "type": "select", "options": ["Corded electric", "Battery", "Petrol", "Manual"], "required": true, "ai": "visual", "group": "Specs"},
  {"key": "accessories", "label": "Accessories", "type": "text", "required": false, "ai": "visual", "group": "Kit"},
  {"key": "working_condition", "label": "Working condition", "type": "select", "options": ["Fully working", "Minor issues"], "required": true, "ai": "never", "group": "Condition"},
  {"key": "maintenance_date", "label": "Last maintenance", "type": "date", "required": false, "ai": "never", "group": "Condition"},
  {"key": "safety_condition", "label": "Safety condition", "type": "textarea", "required": true, "ai": "never", "group": "Condition", "question": "Are guards, cables, switches and plugs intact? Describe any safety concerns."}
 ]}')
on conflict (slug) do nothing;
