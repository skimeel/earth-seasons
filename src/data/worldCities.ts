import type { CityConfig, CityId } from '../types';

export const DEFAULT_PINNED_CITY_IDS: readonly CityId[] = ['melbourne', 'london', 'jakarta'];

type CityTuple = readonly [id: string, name: string, country: string, lat: number, lon: number, ianaTz: string];

// Compact offline catalog: [id, name, country, lat, lon, ianaTz]
const CITY_TUPLES: readonly CityTuple[] = [
  // Default pinned cities
  ['melbourne', 'Melbourne', 'Australia', -37.81, 144.96, 'Australia/Melbourne'],
  ['london', 'London', 'United Kingdom', 51.51, -0.13, 'Europe/London'],
  ['jakarta', 'Jakarta', 'Indonesia', -6.21, 106.85, 'Asia/Jakarta'],

  // Oceania
  ['sydney', 'Sydney', 'Australia', -33.87, 151.21, 'Australia/Sydney'],
  ['brisbane', 'Brisbane', 'Australia', -27.47, 153.03, 'Australia/Brisbane'],
  ['perth', 'Perth', 'Australia', -31.95, 115.86, 'Australia/Perth'],
  ['adelaide', 'Adelaide', 'Australia', -34.93, 138.6, 'Australia/Adelaide'],
  ['canberra', 'Canberra', 'Australia', -35.28, 149.13, 'Australia/Sydney'],
  ['hobart', 'Hobart', 'Australia', -42.88, 147.33, 'Australia/Hobart'],
  ['darwin', 'Darwin', 'Australia', -12.46, 130.84, 'Australia/Darwin'],
  ['cairns', 'Cairns', 'Australia', -16.92, 145.77, 'Australia/Brisbane'],
  ['alice-springs', 'Alice Springs', 'Australia', -23.7, 133.88, 'Australia/Darwin'],
  ['broome', 'Broome', 'Australia', -17.96, 122.24, 'Australia/Perth'],
  ['eucla', 'Eucla', 'Australia', -31.68, 128.89, 'Australia/Eucla'],
  ['auckland', 'Auckland', 'New Zealand', -36.85, 174.76, 'Pacific/Auckland'],
  ['wellington', 'Wellington', 'New Zealand', -41.29, 174.78, 'Pacific/Auckland'],
  ['christchurch', 'Christchurch', 'New Zealand', -43.53, 172.64, 'Pacific/Auckland'],
  ['queenstown', 'Queenstown', 'New Zealand', -45.03, 168.66, 'Pacific/Auckland'],
  ['invercargill', 'Invercargill', 'New Zealand', -46.41, 168.35, 'Pacific/Auckland'],
  ['waitangi', 'Waitangi (Chatham)', 'New Zealand', -43.95, -176.56, 'Pacific/Chatham'],
  ['suva', 'Suva', 'Fiji', -18.14, 178.44, 'Pacific/Fiji'],
  ['port-moresby', 'Port Moresby', 'Papua New Guinea', -9.44, 147.18, 'Pacific/Port_Moresby'],
  ['noumea', 'Nouméa', 'New Caledonia', -22.28, 166.46, 'Pacific/Noumea'],
  ['apia', 'Apia', 'Samoa', -13.83, -171.76, 'Pacific/Apia'],
  ['pago-pago', 'Pago Pago', 'American Samoa', -14.28, -170.7, 'Pacific/Pago_Pago'],
  ['papeete', 'Papeete', 'French Polynesia', -17.54, -149.57, 'Pacific/Tahiti'],
  ['kiritimati', 'Kiritimati', 'Kiribati', 1.87, -157.43, 'Pacific/Kiritimati'],

  // East Asia
  ['tokyo', 'Tokyo', 'Japan', 35.68, 139.77, 'Asia/Tokyo'],
  ['osaka', 'Osaka', 'Japan', 34.69, 135.5, 'Asia/Tokyo'],
  ['sapporo', 'Sapporo', 'Japan', 43.06, 141.35, 'Asia/Tokyo'],
  ['fukuoka', 'Fukuoka', 'Japan', 33.59, 130.4, 'Asia/Tokyo'],
  ['naha', 'Naha', 'Japan', 26.21, 127.68, 'Asia/Tokyo'],
  ['seoul', 'Seoul', 'South Korea', 37.57, 126.98, 'Asia/Seoul'],
  ['busan', 'Busan', 'South Korea', 35.18, 129.08, 'Asia/Seoul'],
  ['taipei', 'Taipei', 'Taiwan', 25.03, 121.57, 'Asia/Taipei'],
  ['kaohsiung', 'Kaohsiung', 'Taiwan', 22.63, 120.3, 'Asia/Taipei'],
  ['hong-kong', 'Hong Kong', 'China', 22.32, 114.17, 'Asia/Hong_Kong'],
  ['macau', 'Macau', 'China', 22.2, 113.54, 'Asia/Macau'],
  ['beijing', 'Beijing', 'China', 39.9, 116.41, 'Asia/Shanghai'],
  ['shanghai', 'Shanghai', 'China', 31.23, 121.47, 'Asia/Shanghai'],
  ['guangzhou', 'Guangzhou', 'China', 23.13, 113.26, 'Asia/Shanghai'],
  ['shenzhen', 'Shenzhen', 'China', 22.54, 114.06, 'Asia/Shanghai'],
  ['chengdu', 'Chengdu', 'China', 30.57, 104.07, 'Asia/Shanghai'],
  ['chongqing', 'Chongqing', 'China', 29.56, 106.55, 'Asia/Shanghai'],
  ['xian', 'Xi\'an', 'China', 34.34, 108.94, 'Asia/Shanghai'],
  ['hangzhou', 'Hangzhou', 'China', 30.27, 120.16, 'Asia/Shanghai'],
  ['harbin', 'Harbin', 'China', 45.8, 126.53, 'Asia/Shanghai'],
  ['kunming', 'Kunming', 'China', 24.88, 102.83, 'Asia/Shanghai'],
  ['urumqi', 'Ürümqi', 'China', 43.83, 87.62, 'Asia/Urumqi'],
  ['ulaanbaatar', 'Ulaanbaatar', 'Mongolia', 47.92, 106.92, 'Asia/Ulaanbaatar'],

  // Southeast Asia
  ['singapore', 'Singapore', 'Singapore', 1.35, 103.82, 'Asia/Singapore'],
  ['bangkok', 'Bangkok', 'Thailand', 13.75, 100.5, 'Asia/Bangkok'],
  ['chiang-mai', 'Chiang Mai', 'Thailand', 18.79, 98.98, 'Asia/Bangkok'],
  ['phuket', 'Phuket', 'Thailand', 7.88, 98.39, 'Asia/Bangkok'],
  ['kuala-lumpur', 'Kuala Lumpur', 'Malaysia', 3.14, 101.69, 'Asia/Kuala_Lumpur'],
  ['penang', 'Penang', 'Malaysia', 5.41, 100.33, 'Asia/Kuala_Lumpur'],
  ['kuching', 'Kuching', 'Malaysia', 1.55, 110.36, 'Asia/Kuching'],
  ['surabaya', 'Surabaya', 'Indonesia', -7.25, 112.75, 'Asia/Jakarta'],
  ['denpasar', 'Denpasar (Bali)', 'Indonesia', -8.67, 115.21, 'Asia/Makassar'],
  ['medan', 'Medan', 'Indonesia', 3.59, 98.67, 'Asia/Jakarta'],
  ['makassar', 'Makassar', 'Indonesia', -5.14, 119.43, 'Asia/Makassar'],
  ['jayapura', 'Jayapura', 'Indonesia', -2.53, 140.72, 'Asia/Jayapura'],
  ['manila', 'Manila', 'Philippines', 14.6, 120.98, 'Asia/Manila'],
  ['cebu', 'Cebu City', 'Philippines', 10.32, 123.89, 'Asia/Manila'],
  ['davao', 'Davao City', 'Philippines', 7.19, 125.46, 'Asia/Manila'],
  ['hanoi', 'Hanoi', 'Vietnam', 21.03, 105.85, 'Asia/Ho_Chi_Minh'],
  ['ho-chi-minh-city', 'Ho Chi Minh City', 'Vietnam', 10.82, 106.63, 'Asia/Ho_Chi_Minh'],
  ['da-nang', 'Da Nang', 'Vietnam', 16.05, 108.2, 'Asia/Ho_Chi_Minh'],
  ['phnom-penh', 'Phnom Penh', 'Cambodia', 11.56, 104.92, 'Asia/Phnom_Penh'],
  ['vientiane', 'Vientiane', 'Laos', 17.97, 102.63, 'Asia/Vientiane'],
  ['yangon', 'Yangon', 'Myanmar', 16.87, 96.2, 'Asia/Yangon'],
  ['bandar-seri-begawan', 'Bandar Seri Begawan', 'Brunei', 4.9, 114.94, 'Asia/Brunei'],
  ['dili', 'Dili', 'Timor-Leste', -8.56, 125.57, 'Asia/Dili'],

  // South & Central Asia
  ['mumbai', 'Mumbai', 'India', 19.08, 72.88, 'Asia/Kolkata'],
  ['delhi', 'Delhi', 'India', 28.61, 77.21, 'Asia/Kolkata'],
  ['bengaluru', 'Bengaluru', 'India', 12.97, 77.59, 'Asia/Kolkata'],
  ['chennai', 'Chennai', 'India', 13.08, 80.27, 'Asia/Kolkata'],
  ['kolkata', 'Kolkata', 'India', 22.57, 88.36, 'Asia/Kolkata'],
  ['hyderabad', 'Hyderabad', 'India', 17.39, 78.49, 'Asia/Kolkata'],
  ['jaipur', 'Jaipur', 'India', 26.91, 75.79, 'Asia/Kolkata'],
  ['kochi', 'Kochi', 'India', 9.93, 76.27, 'Asia/Kolkata'],
  ['karachi', 'Karachi', 'Pakistan', 24.86, 67.0, 'Asia/Karachi'],
  ['lahore', 'Lahore', 'Pakistan', 31.52, 74.36, 'Asia/Karachi'],
  ['islamabad', 'Islamabad', 'Pakistan', 33.68, 73.05, 'Asia/Karachi'],
  ['dhaka', 'Dhaka', 'Bangladesh', 23.81, 90.41, 'Asia/Dhaka'],
  ['chittagong', 'Chittagong', 'Bangladesh', 22.36, 91.78, 'Asia/Dhaka'],
  ['colombo', 'Colombo', 'Sri Lanka', 6.93, 79.86, 'Asia/Colombo'],
  ['kathmandu', 'Kathmandu', 'Nepal', 27.72, 85.32, 'Asia/Kathmandu'],
  ['thimphu', 'Thimphu', 'Bhutan', 27.47, 89.64, 'Asia/Thimphu'],
  ['male', 'Malé', 'Maldives', 4.18, 73.51, 'Indian/Maldives'],
  ['kabul', 'Kabul', 'Afghanistan', 34.56, 69.21, 'Asia/Kabul'],
  ['tashkent', 'Tashkent', 'Uzbekistan', 41.3, 69.24, 'Asia/Tashkent'],
  ['almaty', 'Almaty', 'Kazakhstan', 43.22, 76.85, 'Asia/Almaty'],
  ['astana', 'Astana', 'Kazakhstan', 51.17, 71.47, 'Asia/Almaty'],
  ['bishkek', 'Bishkek', 'Kyrgyzstan', 42.87, 74.57, 'Asia/Bishkek'],
  ['dushanbe', 'Dushanbe', 'Tajikistan', 38.56, 68.79, 'Asia/Dushanbe'],
  ['ashgabat', 'Ashgabat', 'Turkmenistan', 37.96, 58.33, 'Asia/Ashgabat'],
  ['baku', 'Baku', 'Azerbaijan', 40.41, 49.87, 'Asia/Baku'],
  ['yerevan', 'Yerevan', 'Armenia', 40.18, 44.51, 'Asia/Yerevan'],
  ['tbilisi', 'Tbilisi', 'Georgia', 41.72, 44.78, 'Asia/Tbilisi'],

  // Middle East
  ['dubai', 'Dubai', 'United Arab Emirates', 25.2, 55.27, 'Asia/Dubai'],
  ['doha', 'Doha', 'Qatar', 25.29, 51.53, 'Asia/Qatar'],
  ['riyadh', 'Riyadh', 'Saudi Arabia', 24.71, 46.68, 'Asia/Riyadh'],
  ['jeddah', 'Jeddah', 'Saudi Arabia', 21.49, 39.19, 'Asia/Riyadh'],
  ['muscat', 'Muscat', 'Oman', 23.59, 58.41, 'Asia/Muscat'],
  ['kuwait-city', 'Kuwait City', 'Kuwait', 29.38, 47.98, 'Asia/Kuwait'],
  ['manama', 'Manama', 'Bahrain', 26.23, 50.59, 'Asia/Bahrain'],
  ['tehran', 'Tehran', 'Iran', 35.69, 51.39, 'Asia/Tehran'],
  ['baghdad', 'Baghdad', 'Iraq', 33.31, 44.37, 'Asia/Baghdad'],
  ['amman', 'Amman', 'Jordan', 31.95, 35.93, 'Asia/Amman'],
  ['beirut', 'Beirut', 'Lebanon', 33.89, 35.5, 'Asia/Beirut'],
  ['damascus', 'Damascus', 'Syria', 33.51, 36.28, 'Asia/Damascus'],
  ['jerusalem', 'Jerusalem', 'Israel', 31.77, 35.21, 'Asia/Jerusalem'],
  ['tel-aviv', 'Tel Aviv', 'Israel', 32.09, 34.78, 'Asia/Jerusalem'],
  ['ankara', 'Ankara', 'Turkey', 39.93, 32.86, 'Europe/Istanbul'],
  ['istanbul', 'Istanbul', 'Turkey', 41.01, 28.98, 'Europe/Istanbul'],
  ['izmir', 'İzmir', 'Turkey', 38.42, 27.14, 'Europe/Istanbul'],
  ['sanaa', 'Sanaa', 'Yemen', 15.37, 44.19, 'Asia/Aden'],

  // Europe
  ['edinburgh', 'Edinburgh', 'United Kingdom', 55.95, -3.19, 'Europe/London'],
  ['belfast', 'Belfast', 'United Kingdom', 54.6, -5.93, 'Europe/London'],
  ['dublin', 'Dublin', 'Ireland', 53.35, -6.26, 'Europe/Dublin'],
  ['paris', 'Paris', 'France', 48.86, 2.35, 'Europe/Paris'],
  ['lyon', 'Lyon', 'France', 45.76, 4.84, 'Europe/Paris'],
  ['marseille', 'Marseille', 'France', 43.3, 5.37, 'Europe/Paris'],
  ['bordeaux', 'Bordeaux', 'France', 44.84, -0.58, 'Europe/Paris'],
  ['madrid', 'Madrid', 'Spain', 40.42, -3.7, 'Europe/Madrid'],
  ['barcelona', 'Barcelona', 'Spain', 41.39, 2.17, 'Europe/Madrid'],
  ['seville', 'Seville', 'Spain', 37.39, -5.98, 'Europe/Madrid'],
  ['malaga', 'Málaga', 'Spain', 36.72, -4.42, 'Europe/Madrid'],
  ['las-palmas', 'Las Palmas', 'Spain', 28.12, -15.44, 'Atlantic/Canary'],
  ['lisbon', 'Lisbon', 'Portugal', 38.72, -9.14, 'Europe/Lisbon'],
  ['porto', 'Porto', 'Portugal', 41.16, -8.63, 'Europe/Lisbon'],
  ['ponta-delgada', 'Ponta Delgada', 'Portugal', 37.74, -25.68, 'Atlantic/Azores'],
  ['rome', 'Rome', 'Italy', 41.9, 12.5, 'Europe/Rome'],
  ['milan', 'Milan', 'Italy', 45.46, 9.19, 'Europe/Rome'],
  ['naples', 'Naples', 'Italy', 40.85, 14.27, 'Europe/Rome'],
  ['venice', 'Venice', 'Italy', 45.44, 12.32, 'Europe/Rome'],
  ['berlin', 'Berlin', 'Germany', 52.52, 13.41, 'Europe/Berlin'],
  ['munich', 'Munich', 'Germany', 48.14, 11.58, 'Europe/Berlin'],
  ['hamburg', 'Hamburg', 'Germany', 53.55, 9.99, 'Europe/Berlin'],
  ['frankfurt', 'Frankfurt', 'Germany', 50.11, 8.68, 'Europe/Berlin'],
  ['amsterdam', 'Amsterdam', 'Netherlands', 52.37, 4.9, 'Europe/Amsterdam'],
  ['brussels', 'Brussels', 'Belgium', 50.85, 4.35, 'Europe/Brussels'],
  ['luxembourg', 'Luxembourg', 'Luxembourg', 49.61, 6.13, 'Europe/Luxembourg'],
  ['zurich', 'Zürich', 'Switzerland', 47.37, 8.54, 'Europe/Zurich'],
  ['geneva', 'Geneva', 'Switzerland', 46.2, 6.14, 'Europe/Zurich'],
  ['vienna', 'Vienna', 'Austria', 48.21, 16.37, 'Europe/Vienna'],
  ['prague', 'Prague', 'Czechia', 50.08, 14.44, 'Europe/Prague'],
  ['bratislava', 'Bratislava', 'Slovakia', 48.15, 17.11, 'Europe/Bratislava'],
  ['budapest', 'Budapest', 'Hungary', 47.5, 19.04, 'Europe/Budapest'],
  ['warsaw', 'Warsaw', 'Poland', 52.23, 21.01, 'Europe/Warsaw'],
  ['krakow', 'Kraków', 'Poland', 50.06, 19.94, 'Europe/Warsaw'],
  ['gdansk', 'Gdańsk', 'Poland', 54.35, 18.65, 'Europe/Warsaw'],
  ['copenhagen', 'Copenhagen', 'Denmark', 55.68, 12.57, 'Europe/Copenhagen'],
  ['stockholm', 'Stockholm', 'Sweden', 59.33, 18.07, 'Europe/Stockholm'],
  ['malmo', 'Malmö', 'Sweden', 55.61, 13.0, 'Europe/Stockholm'],
  ['oslo', 'Oslo', 'Norway', 59.91, 10.75, 'Europe/Oslo'],
  ['bergen', 'Bergen', 'Norway', 60.39, 5.32, 'Europe/Oslo'],
  ['tromso', 'Tromsø', 'Norway', 69.65, 18.96, 'Europe/Oslo'],
  ['longyearbyen', 'Longyearbyen', 'Norway', 78.22, 15.63, 'Arctic/Longyearbyen'],
  ['helsinki', 'Helsinki', 'Finland', 60.17, 24.94, 'Europe/Helsinki'],
  ['rovaniemi', 'Rovaniemi', 'Finland', 66.5, 25.73, 'Europe/Helsinki'],
  ['reykjavik', 'Reykjavík', 'Iceland', 64.15, -21.94, 'Atlantic/Reykjavik'],
  ['nuuk', 'Nuuk', 'Greenland', 64.18, -51.72, 'America/Nuuk'],
  ['tallinn', 'Tallinn', 'Estonia', 59.44, 24.75, 'Europe/Tallinn'],
  ['riga', 'Riga', 'Latvia', 56.95, 24.11, 'Europe/Riga'],
  ['vilnius', 'Vilnius', 'Lithuania', 54.69, 25.28, 'Europe/Vilnius'],
  ['kyiv', 'Kyiv', 'Ukraine', 50.45, 30.52, 'Europe/Kyiv'],
  ['lviv', 'Lviv', 'Ukraine', 49.84, 24.03, 'Europe/Kyiv'],
  ['bucharest', 'Bucharest', 'Romania', 44.43, 26.1, 'Europe/Bucharest'],
  ['sofia', 'Sofia', 'Bulgaria', 42.7, 23.32, 'Europe/Sofia'],
  ['belgrade', 'Belgrade', 'Serbia', 44.79, 20.45, 'Europe/Belgrade'],
  ['zagreb', 'Zagreb', 'Croatia', 45.81, 15.98, 'Europe/Zagreb'],
  ['ljubljana', 'Ljubljana', 'Slovenia', 46.06, 14.51, 'Europe/Ljubljana'],
  ['sarajevo', 'Sarajevo', 'Bosnia and Herzegovina', 43.86, 18.41, 'Europe/Sarajevo'],
  ['athens', 'Athens', 'Greece', 37.98, 23.73, 'Europe/Athens'],
  ['thessaloniki', 'Thessaloniki', 'Greece', 40.64, 22.94, 'Europe/Athens'],
  ['nicosia', 'Nicosia', 'Cyprus', 35.19, 33.38, 'Asia/Nicosia'],
  ['valletta', 'Valletta', 'Malta', 35.9, 14.51, 'Europe/Malta'],
  ['minsk', 'Minsk', 'Belarus', 53.9, 27.56, 'Europe/Minsk'],
  ['moscow', 'Moscow', 'Russia', 55.76, 37.62, 'Europe/Moscow'],
  ['saint-petersburg', 'Saint Petersburg', 'Russia', 59.93, 30.36, 'Europe/Moscow'],
  ['murmansk', 'Murmansk', 'Russia', 68.97, 33.08, 'Europe/Moscow'],
  ['yekaterinburg', 'Yekaterinburg', 'Russia', 56.84, 60.6, 'Asia/Yekaterinburg'],
  ['novosibirsk', 'Novosibirsk', 'Russia', 55.01, 82.93, 'Asia/Novosibirsk'],
  ['irkutsk', 'Irkutsk', 'Russia', 52.29, 104.28, 'Asia/Irkutsk'],
  ['vladivostok', 'Vladivostok', 'Russia', 43.12, 131.89, 'Asia/Vladivostok'],

  // Africa
  ['cairo', 'Cairo', 'Egypt', 30.04, 31.24, 'Africa/Cairo'],
  ['alexandria', 'Alexandria', 'Egypt', 31.2, 29.92, 'Africa/Cairo'],
  ['casablanca', 'Casablanca', 'Morocco', 33.57, -7.59, 'Africa/Casablanca'],
  ['marrakech', 'Marrakech', 'Morocco', 31.63, -7.98, 'Africa/Casablanca'],
  ['algiers', 'Algiers', 'Algeria', 36.75, 3.06, 'Africa/Algiers'],
  ['tunis', 'Tunis', 'Tunisia', 36.81, 10.18, 'Africa/Tunis'],
  ['tripoli', 'Tripoli', 'Libya', 32.89, 13.19, 'Africa/Tripoli'],
  ['khartoum', 'Khartoum', 'Sudan', 15.5, 32.56, 'Africa/Khartoum'],
  ['addis-ababa', 'Addis Ababa', 'Ethiopia', 9.03, 38.75, 'Africa/Addis_Ababa'],
  ['nairobi', 'Nairobi', 'Kenya', -1.29, 36.82, 'Africa/Nairobi'],
  ['mombasa', 'Mombasa', 'Kenya', -4.04, 39.67, 'Africa/Nairobi'],
  ['kampala', 'Kampala', 'Uganda', 0.35, 32.58, 'Africa/Kampala'],
  ['kigali', 'Kigali', 'Rwanda', -1.94, 30.06, 'Africa/Kigali'],
  ['dar-es-salaam', 'Dar es Salaam', 'Tanzania', -6.79, 39.21, 'Africa/Dar_es_Salaam'],
  ['mogadishu', 'Mogadishu', 'Somalia', 2.05, 45.32, 'Africa/Mogadishu'],
  ['kinshasa', 'Kinshasa', 'DR Congo', -4.44, 15.27, 'Africa/Kinshasa'],
  ['luanda', 'Luanda', 'Angola', -8.84, 13.23, 'Africa/Luanda'],
  ['windhoek', 'Windhoek', 'Namibia', -22.56, 17.07, 'Africa/Windhoek'],
  ['gaborone', 'Gaborone', 'Botswana', -24.63, 25.92, 'Africa/Gaborone'],
  ['harare', 'Harare', 'Zimbabwe', -17.83, 31.05, 'Africa/Harare'],
  ['lusaka', 'Lusaka', 'Zambia', -15.39, 28.32, 'Africa/Lusaka'],
  ['maputo', 'Maputo', 'Mozambique', -25.97, 32.57, 'Africa/Maputo'],
  ['antananarivo', 'Antananarivo', 'Madagascar', -18.88, 47.51, 'Indian/Antananarivo'],
  ['port-louis', 'Port Louis', 'Mauritius', -20.16, 57.5, 'Indian/Mauritius'],
  ['cape-town', 'Cape Town', 'South Africa', -33.92, 18.42, 'Africa/Johannesburg'],
  ['johannesburg', 'Johannesburg', 'South Africa', -26.2, 28.05, 'Africa/Johannesburg'],
  ['durban', 'Durban', 'South Africa', -29.86, 31.02, 'Africa/Johannesburg'],
  ['lagos', 'Lagos', 'Nigeria', 6.52, 3.38, 'Africa/Lagos'],
  ['abuja', 'Abuja', 'Nigeria', 9.08, 7.4, 'Africa/Lagos'],
  ['accra', 'Accra', 'Ghana', 5.6, -0.19, 'Africa/Accra'],
  ['abidjan', 'Abidjan', 'Côte d\'Ivoire', 5.36, -4.01, 'Africa/Abidjan'],
  ['dakar', 'Dakar', 'Senegal', 14.72, -17.47, 'Africa/Dakar'],
  ['douala', 'Douala', 'Cameroon', 4.05, 9.77, 'Africa/Douala'],
  ['yaounde', 'Yaoundé', 'Cameroon', 3.85, 11.5, 'Africa/Douala'],
  ['libreville', 'Libreville', 'Gabon', 0.42, 9.47, 'Africa/Libreville'],
  ['bamako', 'Bamako', 'Mali', 12.64, -8.0, 'Africa/Bamako'],

  // North & Central America & Caribbean
  ['new-york', 'New York', 'United States', 40.71, -74.01, 'America/New_York'],
  ['los-angeles', 'Los Angeles', 'United States', 34.05, -118.24, 'America/Los_Angeles'],
  ['chicago', 'Chicago', 'United States', 41.88, -87.63, 'America/Chicago'],
  ['houston', 'Houston', 'United States', 29.76, -95.37, 'America/Chicago'],
  ['phoenix', 'Phoenix', 'United States', 33.45, -112.07, 'America/Phoenix'],
  ['dallas', 'Dallas', 'United States', 32.78, -96.8, 'America/Chicago'],
  ['austin', 'Austin', 'United States', 30.27, -97.74, 'America/Chicago'],
  ['seattle', 'Seattle', 'United States', 47.61, -122.33, 'America/Los_Angeles'],
  ['san-francisco', 'San Francisco', 'United States', 37.77, -122.42, 'America/Los_Angeles'],
  ['denver', 'Denver', 'United States', 39.74, -104.99, 'America/Denver'],
  ['washington-dc', 'Washington, D.C.', 'United States', 38.91, -77.04, 'America/New_York'],
  ['boston', 'Boston', 'United States', 42.36, -71.06, 'America/New_York'],
  ['miami', 'Miami', 'United States', 25.76, -80.19, 'America/New_York'],
  ['atlanta', 'Atlanta', 'United States', 33.75, -84.39, 'America/New_York'],
  ['minneapolis', 'Minneapolis', 'United States', 44.98, -93.27, 'America/Chicago'],
  ['detroit', 'Detroit', 'United States', 42.33, -83.05, 'America/Detroit'],
  ['portland', 'Portland', 'United States', 45.52, -122.68, 'America/Los_Angeles'],
  ['las-vegas', 'Las Vegas', 'United States', 36.17, -115.14, 'America/Los_Angeles'],
  ['new-orleans', 'New Orleans', 'United States', 29.95, -90.07, 'America/Chicago'],
  ['nashville', 'Nashville', 'United States', 36.16, -86.78, 'America/Chicago'],
  ['anchorage', 'Anchorage', 'United States', 61.22, -149.9, 'America/Anchorage'],
  ['fairbanks', 'Fairbanks', 'United States', 64.84, -147.72, 'America/Anchorage'],
  ['honolulu', 'Honolulu', 'United States', 21.31, -157.86, 'Pacific/Honolulu'],
  ['toronto', 'Toronto', 'Canada', 43.65, -79.38, 'America/Toronto'],
  ['montreal', 'Montréal', 'Canada', 45.5, -73.57, 'America/Toronto'],
  ['vancouver', 'Vancouver', 'Canada', 49.28, -123.12, 'America/Vancouver'],
  ['calgary', 'Calgary', 'Canada', 51.05, -114.07, 'America/Edmonton'],
  ['ottawa', 'Ottawa', 'Canada', 45.42, -75.7, 'America/Toronto'],
  ['winnipeg', 'Winnipeg', 'Canada', 49.9, -97.14, 'America/Winnipeg'],
  ['quebec-city', 'Québec City', 'Canada', 46.81, -71.21, 'America/Toronto'],
  ['halifax', 'Halifax', 'Canada', 44.65, -63.57, 'America/Halifax'],
  ['st-johns', 'St. John\'s', 'Canada', 47.56, -52.71, 'America/St_Johns'],
  ['iqaluit', 'Iqaluit', 'Canada', 63.75, -68.52, 'America/Iqaluit'],
  ['yellowknife', 'Yellowknife', 'Canada', 62.45, -114.37, 'America/Yellowknife'],
  ['mexico-city', 'Mexico City', 'Mexico', 19.43, -99.13, 'America/Mexico_City'],
  ['guadalajara', 'Guadalajara', 'Mexico', 20.66, -103.35, 'America/Mexico_City'],
  ['monterrey', 'Monterrey', 'Mexico', 25.69, -100.32, 'America/Monterrey'],
  ['cancun', 'Cancún', 'Mexico', 21.16, -86.85, 'America/Cancun'],
  ['tijuana', 'Tijuana', 'Mexico', 32.51, -117.04, 'America/Tijuana'],
  ['guatemala-city', 'Guatemala City', 'Guatemala', 14.63, -90.51, 'America/Guatemala'],
  ['san-jose-cr', 'San José', 'Costa Rica', 9.93, -84.09, 'America/Costa_Rica'],
  ['panama-city', 'Panama City', 'Panama', 8.98, -79.52, 'America/Panama'],
  ['havana', 'Havana', 'Cuba', 23.11, -82.37, 'America/Havana'],
  ['kingston', 'Kingston', 'Jamaica', 17.97, -76.79, 'America/Jamaica'],
  ['santo-domingo', 'Santo Domingo', 'Dominican Republic', 18.49, -69.93, 'America/Santo_Domingo'],
  ['san-juan', 'San Juan', 'Puerto Rico', 18.47, -66.11, 'America/Puerto_Rico'],
  ['nassau', 'Nassau', 'Bahamas', 25.04, -77.35, 'America/Nassau'],
  ['bridgetown', 'Bridgetown', 'Barbados', 13.11, -59.54, 'America/Barbados'],

  // South America
  ['sao-paulo', 'São Paulo', 'Brazil', -23.55, -46.63, 'America/Sao_Paulo'],
  ['rio-de-janeiro', 'Rio de Janeiro', 'Brazil', -22.91, -43.17, 'America/Sao_Paulo'],
  ['brasilia', 'Brasília', 'Brazil', -15.79, -47.88, 'America/Sao_Paulo'],
  ['salvador', 'Salvador', 'Brazil', -12.97, -38.5, 'America/Bahia'],
  ['fortaleza', 'Fortaleza', 'Brazil', -3.73, -38.53, 'America/Fortaleza'],
  ['manaus', 'Manaus', 'Brazil', -3.12, -60.02, 'America/Manaus'],
  ['recife', 'Recife', 'Brazil', -8.05, -34.88, 'America/Recife'],
  ['porto-alegre', 'Porto Alegre', 'Brazil', -30.03, -51.22, 'America/Sao_Paulo'],
  ['belem', 'Belém', 'Brazil', -1.46, -48.5, 'America/Belem'],
  ['buenos-aires', 'Buenos Aires', 'Argentina', -34.6, -58.38, 'America/Argentina/Buenos_Aires'],
  ['cordoba', 'Córdoba', 'Argentina', -31.42, -64.19, 'America/Argentina/Cordoba'],
  ['mendoza', 'Mendoza', 'Argentina', -32.89, -68.84, 'America/Argentina/Mendoza'],
  ['ushuaia', 'Ushuaia', 'Argentina', -54.8, -68.3, 'America/Argentina/Ushuaia'],
  ['santiago', 'Santiago', 'Chile', -33.45, -70.67, 'America/Santiago'],
  ['punta-arenas', 'Punta Arenas', 'Chile', -53.16, -70.92, 'America/Punta_Arenas'],
  ['lima', 'Lima', 'Peru', -12.05, -77.04, 'America/Lima'],
  ['cusco', 'Cusco', 'Peru', -13.53, -71.97, 'America/Lima'],
  ['bogota', 'Bogotá', 'Colombia', 4.71, -74.07, 'America/Bogota'],
  ['medellin', 'Medellín', 'Colombia', 6.24, -75.58, 'America/Bogota'],
  ['cali', 'Cali', 'Colombia', 3.45, -76.53, 'America/Bogota'],
  ['cartagena', 'Cartagena', 'Colombia', 10.39, -75.48, 'America/Bogota'],
  ['quito', 'Quito', 'Ecuador', -0.18, -78.47, 'America/Guayaquil'],
  ['guayaquil', 'Guayaquil', 'Ecuador', -2.17, -79.92, 'America/Guayaquil'],
  ['caracas', 'Caracas', 'Venezuela', 10.48, -66.9, 'America/Caracas'],
  ['la-paz', 'La Paz', 'Bolivia', -16.5, -68.15, 'America/La_Paz'],
  ['asuncion', 'Asunción', 'Paraguay', -25.26, -57.58, 'America/Asuncion'],
  ['montevideo', 'Montevideo', 'Uruguay', -34.9, -56.16, 'America/Montevideo'],
  ['paramaribo', 'Paramaribo', 'Suriname', 5.85, -55.2, 'America/Paramaribo'],
  ['cayenne', 'Cayenne', 'French Guiana', 4.94, -52.33, 'America/Cayenne'],
];

function hydrateCity(tuple: CityTuple): CityConfig {
  const [id, name, country, lat, lon, ianaTz] = tuple;
  const isTropical = Math.abs(lat) <= 23.5;
  return {
    id,
    name,
    country,
    lat,
    lon,
    ianaTz,
    isTropical,
    regionLabel: isTropical ? 'Tropical' : lat >= 0 ? 'North' : 'South',
  };
}

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ø/gi, 'o')
    .replace(/ł/gi, 'l')
    .replace(/đ/gi, 'd')
    .replace(/ß/g, 'ss')
    .replace(/[șş]/gi, 's')
    .replace(/[țţ]/gi, 't')
    .replace(/['.,]/g, '')
    .toLowerCase()
    .trim();
}

export const WORLD_CITIES: readonly CityConfig[] = CITY_TUPLES.map(hydrateCity);

const CITY_BY_ID = new Map<CityId, CityConfig>(WORLD_CITIES.map((city) => [city.id, city]));

interface IndexedCity {
  city: CityConfig;
  index: number;
  nameNorm: string;
  countryNorm: string;
  nameWords: readonly string[];
}

const SEARCH_INDEX: readonly IndexedCity[] = WORLD_CITIES.map((city, index) => {
  const nameNorm = normalizeSearchText(city.name);
  return {
    city,
    index,
    nameNorm,
    countryNorm: normalizeSearchText(city.country),
    nameWords: nameNorm.split(/[\s\-(),.']+/).filter(Boolean),
  };
});

export function getCityById(id: CityId): CityConfig | undefined {
  return CITY_BY_ID.get(id);
}

export function searchCities(query: string, limit = 20): CityConfig[] {
  const safeLimit = Math.max(0, Math.floor(limit));
  if (safeLimit === 0) {
    return [];
  }

  const q = normalizeSearchText(query);
  if (!q) {
    return WORLD_CITIES.slice(0, safeLimit);
  }

  const matches: Array<{ city: CityConfig; rank: number; index: number }> = [];

  for (const entry of SEARCH_INDEX) {
    let rank = -1;
    if (entry.nameNorm === q) {
      rank = 0;
    } else if (entry.nameNorm.startsWith(q)) {
      rank = 1;
    } else if (entry.nameWords.some((word) => word.startsWith(q))) {
      rank = 2;
    } else if (entry.nameNorm.includes(q)) {
      rank = 3;
    } else if (entry.countryNorm.startsWith(q)) {
      rank = 4;
    } else if (entry.countryNorm.includes(q)) {
      rank = 5;
    }

    if (rank !== -1) {
      matches.push({ city: entry.city, rank, index: entry.index });
    }
  }

  matches.sort((a, b) => a.rank - b.rank || a.index - b.index);
  return matches.slice(0, safeLimit).map((m) => m.city);
}
