namespace IMSERP.API.Services;

public static class IndiaGeoData
{
    public static readonly IReadOnlyList<string> StatesAndUts = new[]
    {
        "ANDAMAN AND NICOBAR ISLANDS",
        "ANDHRA PRADESH",
        "ARUNACHAL PRADESH",
        "ASSAM",
        "BIHAR",
        "CHANDIGARH",
        "CHHATTISGARH",
        "DADRA AND NAGAR HAVELI AND DAMAN AND DIU",
        "DELHI",
        "GOA",
        "GUJARAT",
        "HARYANA",
        "HIMACHAL PRADESH",
        "JAMMU AND KASHMIR",
        "JHARKHAND",
        "KARNATAKA",
        "KERALA",
        "LADAKH",
        "LAKSHADWEEP",
        "MADHYA PRADESH",
        "MAHARASHTRA",
        "MANIPUR",
        "MEGHALAYA",
        "MIZORAM",
        "NAGALAND",
        "ODISHA",
        "PUDUCHERRY",
        "PUNJAB",
        "RAJASTHAN",
        "SIKKIM",
        "TAMIL NADU",
        "TELANGANA",
        "TRIPURA",
        "UTTAR PRADESH",
        "UTTARAKHAND",
        "WEST BENGAL"
    };

    private static readonly Dictionary<string, string[]> StateDistricts = new(StringComparer.OrdinalIgnoreCase)
    {
        ["BIHAR"] = new[]
        {
            "ARARIA", "ARWAL", "AURANGABAD", "BANKA", "BEGUSARAI", "BHAGALPUR", "BHOJPUR", "BUXAR",
            "DARBHANGA", "EAST CHAMPARAN", "GAYA", "GOPALGANJ", "JAMUI", "JEHANABAD", "KAIMUR",
            "KATIHAR", "KHAGARIA", "KISHANGANJ", "LAKHISARAI", "MADHEPURA", "MADHUBANI", "MUNGER",
            "MUZAFFARPUR", "NALANDA", "NAWADA", "PATNA", "PURNIA", "ROHTAS", "SAHARSA", "SAMASTIPUR",
            "SARAN", "SHEIKHPURA", "SHEOHAR", "SITAMARHI", "SIWAN", "SUPAUL", "VAISHALI", "WEST CHAMPARAN"
        },
        ["JHARKHAND"] = new[]
        {
            "BOKARO", "CHATRA", "DEOGHAR", "DHANBAD", "DUMKA", "EAST SINGHBHUM", "GARHWA", "GIRIDIH",
            "GODDA", "GUMLA", "HAZARIBAGH", "JAMTARA", "KHUNTI", "KODARMA", "LATEHAR", "LOHARDAGA",
            "PAKUR", "PALAMU", "RAMGARH", "RANCHI", "SAHIBGANJ", "SERAIKELA KHARSAWAN", "SIMDEGA", "WEST SINGHBHUM"
        },
        ["UTTAR PRADESH"] = new[]
        {
            "AGRA", "ALIGARH", "AMBEDKAR NAGAR", "AMETHI", "AMROHA", "AURAIYA", "AYODHYA", "AZAMGARH",
            "BAGHPAT", "BAHRAICH", "BALLIA", "BALRAMPUR", "BANDA", "BARABANKI", "BAREILLY", "BASTI",
            "BHADOHI", "BIJNOR", "BUDAUN", "BULANDSHAHR", "CHANDAULI", "CHITRAKOOT", "DEORIA", "ETAH",
            "ETAWAH", "FARRUKHABAD", "FATEHPUR", "FIROZABAD", "GAUTAM BUDDHA NAGAR", "GHAZIABAD", "GHAZIPUR",
            "GONDA", "GORAKHPUR", "HAMIRPUR", "HAPUR", "HARDOI", "HATHRAS", "JALAUN", "JAUNPUR", "JHANSI",
            "KANNAUJ", "KANPUR DEHAT", "KANPUR NAGAR", "KASGANJ", "KAUSHAMBI", "KUSHI NAGAR", "LAKHIMPUR KHERI",
            "LALITPUR", "LUCKNOW", "MAHARAJGANJ", "MAHOBA", "MAINPURI", "MATHURA", "MAU", "MEERUT", "MIRZAPUR",
            "MORADABAD", "MUZAFFARNAGAR", "PILIBHIT", "PRATAPGARH", "PRAYAGRAJ", "RAEBARELI", "RAMPUR",
            "SAHARANPUR", "SAMBHAL", "SANT KABIR NAGAR", "SHAHJAHANPUR", "SHAMLI", "SHRAVASTI", "SIDDHARTHNAGAR",
            "SITAPUR", "SONBHADRA", "SULTANPUR", "UNNAO", "VARANASI"
        },
        ["WEST BENGAL"] = new[]
        {
            "ALIPURDUAR", "BANKURA", "BIRBHUM", "COOCH BEHAR", "DAKSHIN DINAJPUR", "DARJEELING", "HOOGHLY",
            "HOWRAH", "JALPAIGURI", "JHARGRAM", "KALIMPONG", "KOLKATA", "MALDA", "MURSHIDABAD", "NADIA",
            "NORTH 24 PARGANAS", "PASCHIM BARDHAMAN", "PASCHIM MEDINIPUR", "PURBA BARDHAMAN", "PURBA MEDINIPUR",
            "PURULIA", "SOUTH 24 PARGANAS", "UTTAR DINAJPUR"
        },
        ["DELHI"] = new[]
        {
            "CENTRAL DELHI", "EAST DELHI", "NEW DELHI", "NORTH DELHI", "NORTH EAST DELHI",
            "NORTH WEST DELHI", "SHAHDARA", "SOUTH DELHI", "SOUTH EAST DELHI", "SOUTH WEST DELHI", "WEST DELHI"
        },
        ["MAHARASHTRA"] = new[]
        {
            "AHMEDNAGAR", "AKOLA", "AMRAVATI", "AURANGABAD", "BEED", "BHANDARA", "BULDHANA", "CHANDRAPUR",
            "DHULE", "GADCHIROLI", "GONDIA", "HINGOLI", "JALGAON", "JALNA", "KOLHAPUR", "LATUR", "MUMBAI CITY",
            "MUMBAI SUBURBAN", "NAGPUR", "NANDED", "NANDURBAR", "NASHIK", "OSMANABAD", "PALGHAR", "PARBHANI",
            "PUNE", "RAIGAD", "RATNAGIRI", "SANGLI", "SATARA", "SINDHUDURG", "SOLAPUR", "THANE", "WARDHA",
            "WASHIM", "YAVATMAL"
        },
        ["MADHYA PRADESH"] = new[]
        {
            "AGAR MALWA", "ALIRAJPUR", "ANUPPUR", "ASHOKNAGAR", "BALAGHAT", "BARWANI", "BETUL", "BHIND",
            "BHOPAL", "BURHANPUR", "CHHATARPUR", "CHHINDWARA", "DAMOH", "DATIA", "DEWAS", "DHAR", "DINDORI",
            "GUNA", "GWALIOR", "HARDA", "HOSHANGABAD", "INDORE", "JABALPUR", "JHABUA", "KATNI", "KHANDWA",
            "KHARGONE", "MANDLA", "MANDSAUR", "MORENA", "NARSINGHPUR", "NEEMUCH", "NIWARI", "PANNA", "RAISEN",
            "RAJGARH", "RATLAM", "REWA", "SAGAR", "SATNA", "SEHORE", "SEONI", "SHAHDOL", "SHAJAPUR", "SHEOPUR",
            "SHIVPURI", "SIDHI", "SINGRAULI", "TIKAMGARH", "UJJAIN", "UMARIA", "VIDISHA"
        },
        ["RAJASTHAN"] = new[]
        {
            "AJMER", "ALWAR", "BANSWARA", "BARAN", "BARMER", "BHARATPUR", "BHILWARA", "BIKANER", "BUNDI",
            "CHITTORGARH", "CHURU", "DAUSA", "DHOLPUR", "DUNGARPUR", "HANUMANGARH", "JAIPUR", "JAISALMER",
            "JALORE", "JHALAWAR", "JHUNJHUNU", "JODHPUR", "KARAULI", "KOTA", "NAGAUR", "PALI", "PRATAPGARH",
            "RAJSAMAND", "SAWAI MADHOPUR", "SIKAR", "SIROHI", "SRI GANGANAGAR", "TONK", "UDAIPUR"
        },
        ["ODISHA"] = new[]
        {
            "ANGUL", "BALANGIR", "BALASORE", "BARGARH", "BHADRAK", "BOUDH", "CUTTACK", "DEOGARH", "DHENKANAL",
            "GAJAPATI", "GANJAM", "JAGATSINGHPUR", "JAJPUR", "JHARSUGUDA", "KALAHANDI", "KANDHAMAL", "KENDRAPARA",
            "KENDUJHAR", "KHORDHA", "KORAPUT", "MALKANGIRI", "MAYURBHANJ", "NABARANGPUR", "NAYAGARH", "NUAPADA",
            "PURI", "RAYAGADA", "SAMBALPUR", "SUBARNAPUR", "SUNDARGARH"
        },
        ["HARYANA"] = new[]
        {
            "AMBALA", "BHIWANI", "CHARKHI DADRI", "FARIDABAD", "FATEHABAD", "GURUGRAM", "HISAR", "JHAJJAR",
            "JIND", "KAITHAL", "KARNAL", "KURUKSHETRA", "MAHENDRAGARH", "NUH", "PALWAL", "PANCHKULA",
            "PANIPAT", "REWARI", "ROHTAK", "SIRSA", "SONIPAT", "YAMUNANAGAR"
        },
        ["PUNJAB"] = new[]
        {
            "AMRITSAR", "BARNALA", "BATHINDA", "FARIDKOT", "FATEHGARH SAHIB", "FAZILKA", "FEROZEPUR", "GURDASPUR",
            "HOSHIARPUR", "JALANDHAR", "KAPURTHALA", "LUDHIANA", "MALERKOTLA", "MANSA", "MOGA", "MUKTSAR",
            "PATHANKOT", "PATIALA", "RUPNAGAR", "SAHIBZADA AJIT SINGH NAGAR", "SANGRUR", "SHAHID BHAGAT SINGH NAGAR",
            "TARN TARAN"
        },
        ["ASSAM"] = new[]
        {
            "BAKSA", "BARPETA", "BONGAIGAON", "CACHAR", "CHARAIDEO", "CHIRANG", "DARRANG", "DHEMAJI", "DHUBRI",
            "DIBRUGARH", "DIMA HASAO", "GOALPARA", "GOLAGHAT", "HAILAKANDI", "JORHAT", "KAMRUP", "KAMRUP METROPOLITAN",
            "KARBI ANGLONG", "KARIMGANJ", "KOKRAJHAR", "LAKHIMPUR", "MAJULI", "MORIGAON", "NAGAON", "NALBARI",
            "SIVASAGAR", "SONITPUR", "SOUTH SALMARA-MANKACHAR", "TINSUKIA", "UDALGURI", "WEST KARBI ANGLONG"
        },
        ["GUJARAT"] = new[]
        {
            "AHMEDABAD", "AMRELI", "ANAND", "ARAVALLI", "BANASKANTHA", "BHARUCH", "BHAVNAGAR", "BOTAD",
            "CHHOTA UDAIPUR", "DAHOD", "DANG", "DEVBHUMI DWARKA", "GANDHINAGAR", "GIR SOMNATH", "JAMNAGAR",
            "JUNAGADH", "KACHCHH", "KHEDA", "MAHISAGAR", "MEHSANA", "MORBI", "NARMADA", "NAVSARI", "PANCHMAHAL",
            "PATAN", "PORBANDAR", "RAJKOT", "SABARKANTHA", "SURAT", "SURENDRANAGAR", "TAPI", "VADODARA", "VALSAD"
        },
        ["KARNATAKA"] = new[]
        {
            "BAGALKOT", "BALLARI", "BELAGAVI", "BENGALURU RURAL", "BENGALURU URBAN", "BIDAR", "CHAMARAJANAGAR",
            "CHIKKABALLAPURA", "CHIKKAMAGALURU", "CHITRADURGA", "DAKSHINA KANNADA", "DAVANAGERE", "DHARWAD",
            "GADAG", "HASSAN", "HAVERI", "KALABURAGI", "KODAGU", "KOLAR", "KOPPAL", "MANDYA", "MYSURU",
            "RAICHUR", "RAMANAGARA", "SHIVAMOGGA", "TUMAKURU", "UDUPI", "UTTARA KANNADA", "VIJAYAPURA", "YADGIR"
        },
        ["TAMIL NADU"] = new[]
        {
            "ARIYALUR", "CHENGALPATTU", "CHENNAI", "COIMBATORE", "CUDDALORE", "DHARMAPURI", "DINDIGUL", "ERODE",
            "KALLAKURICHI", "KANCHEEPURAM", "KANYAKUMARI", "KARUR", "KRISHNAGIRI", "MADURAI", "MAYILADUTHURAI",
            "NAGAPATTINAM", "NAMAKKAL", "NILGIRIS", "PERAMBALUR", "PUDUKKOTTAI", "RAMANATHAPURAM", "RANIPET",
            "SALEM", "SIVAGANGA", "TENKASI", "THANJAVUR", "THENI", "THOOTHUKUDI", "TIRUCHIRAPPALLI", "TIRUNELVELI",
            "TIRUPATHUR", "TIRUPPUR", "TIRUVALLUR", "TIRUVANNAMALAI", "TIRUVARUR", "VELLORE", "VILUPPURAM", "VIRUDHUNAGAR"
        },
        ["KERALA"] = new[]
        {
            "ALAPPUZHA", "ERNAKULAM", "IDUKKI", "KANNUR", "KASARAGOD", "KOLLAM", "KOTTAYAM", "KOZHIKODE",
            "MALAPPURAM", "PALAKKAD", "PATHANAMTHITTA", "THIRUVANANTHAPURAM", "THRISSUR", "WAYANAD"
        },
        ["TELANGANA"] = new[]
        {
            "ADILABAD", "BHADRADRI KOTHAGUDEM", "HYDERABAD", "JAGTIAL", "JANGAON", "JAYASHANKAR BHUPALPALLY",
            "JOGULAMBA GADWAL", "KAMAREDDY", "KARIMNAGAR", "KHAMMAM", "KOMARAM BHEEM", "MAHABUBABAD",
            "MAHABUBNAGAR", "MANCHERIAL", "MEDAK", "MEDCHAL-MALKAJGIRI", "MULUGU", "NAGARKURNOOL", "NALGONDA",
            "NARAYANPET", "NIRMAL", "NIZAMABAD", "PEDDAPALLI", "RAJANNA SIRCILLA", "RANGAREDDY", "SANGAREDDY",
            "SIDDIPET", "SURYAPET", "VIKARABAD", "WANAPARTHY", "WARANGAL", "YADADRI BHUVANAGIRI"
        },
        ["ANDHRA PRADESH"] = new[]
        {
            "ANANTAPUR", "CHITTOOR", "EAST GODAVARI", "GUNTUR", "KADAPA", "KRISHNA", "KURNOOL", "NELLORE",
            "PRAKASAM", "SRIKAKULAM", "VISAKHAPATNAM", "VIZIANAGARAM", "WEST GODAVARI"
        },
        ["UTTARAKHAND"] = new[]
        {
            "ALMORA", "BAGESHWAR", "CHAMOLI", "CHAMPAWAT", "DEHRADUN", "HARIDWAR", "NAINITAL", "PAURI GARHWAL",
            "PITHORAGARH", "RUDRAPRAYAG", "TEHRI GARHWAL", "UDHAM SINGH NAGAR", "UTTARKASHI"
        },
        ["CHHATTISGARH"] = new[]
        {
            "BALOD", "BALODA BAZAR", "BALRAMPUR", "BASTAR", "BEMETARA", "BIJAPUR", "BILASPUR", "DANTEWADA",
            "DHAMTARI", "DURG", "GARIABAND", "JANJGIR-CHAMPA", "JASHPUR", "KABIRDHAM", "KANKER", "KONDAGAON",
            "KORBA", "KOREA", "MAHASAMUND", "MUNGELI", "NARAYANPUR", "RAIGARH", "RAIPUR", "RAJNANDGAON",
            "SUKMA", "SURAJPUR", "SURGUJA"
        },
        ["HIMACHAL PRADESH"] = new[]
        {
            "BILASPUR", "CHAMBA", "HAMIRPUR", "KANGRA", "KINNAUR", "KULLU", "LAHAUL AND SPITI", "MANDI",
            "SHIMLA", "SIRMAUR", "SOLAN", "UNA"
        },
        ["CHANDIGARH"] = new[] { "CHANDIGARH" },
        ["GOA"] = new[] { "NORTH GOA", "SOUTH GOA" },
        ["PUDUCHERRY"] = new[] { "KARAIKAL", "MAHE", "PUDUCHERRY", "YANAM" },
        ["SIKKIM"] = new[] { "EAST SIKKIM", "NORTH SIKKIM", "SOUTH SIKKIM", "WEST SIKKIM" },
        ["TRIPURA"] = new[] { "DHALAI", "GOMATI", "KHOWAI", "NORTH TRIPURA", "SEPAHIJALA", "SOUTH TRIPURA", "UNAKOTI", "WEST TRIPURA" }
    };

    private static readonly Dictionary<string, Dictionary<string, string[]>> DistrictBlocks = new(StringComparer.OrdinalIgnoreCase)
    {
        ["MUZAFFARPUR"] = new(StringComparer.OrdinalIgnoreCase)
        {
            ["AURAI"] = new[] { "843312" },
            ["BANDRA"] = new[] { "843115" },
            ["BOCHAHA"] = new[] { "843103" },
            ["GAIGHAT"] = new[] { "843118" },
            ["KANTI"] = new[] { "843109" },
            ["KATRA"] = new[] { "843321" },
            ["KURHANI"] = new[] { "844120", "843106" },
            ["MARWAN"] = new[] { "843113" },
            ["MINAPUR"] = new[] { "843128" },
            ["MOTIPUR"] = new[] { "843111" },
            ["MURAUL"] = new[] { "843105" },
            ["MUSHAHRI"] = new[] { "842001", "842002" },
            ["PAROO"] = new[] { "843112", "843106", "843120" },
            ["SAHEBGANJ"] = new[] { "843125" },
            ["SAKRA"] = new[] { "843105" },
            ["SARAIYA"] = new[] { "843126", "843127", "843143", "843101" }
        }
    };

    private static readonly Dictionary<string, Dictionary<string, string[]>> BlockPanchayats = new(StringComparer.OrdinalIgnoreCase)
    {
        ["MUZAFFARPUR"] = new(StringComparer.OrdinalIgnoreCase)
        {
            ["SARAIYA"] = new[]
            {
                "AMAITHA",
                "AMBARA TEJ SINGH",
                "BAHILWARA GOBIND",
                "BAHILWARA RUPNATH NORTH",
                "BAHILWARA RUPNATH SOUTH",
                "BAKHRA",
                "BASAITHA",
                "BERUA",
                "CHAK IBRAHIM",
                "CHAKNA",
                "DATAPUR PACHBHINDA",
                "GINJAS",
                "GOPI DHANWAT",
                "GOPINATHPUR DOKRA",
                "GORGAWAN DIH",
                "KHAIRA",
                "KOLHUA",
                "MADHAUL",
                "MANIKPUR",
                "MARWA PAKAR",
                "NARANGI JIWNATH",
                "POKHRAIRA",
                "RAJA RAMPUR",
                "RAMKRISHNA DUBIYAHI",
                "REPURA RAMPUR BALI",
                "REPURA RAMPUR BISNATH",
                "REWA BASANTPUR NORTH",
                "REWA BASANTPUR SOUTH",
                "RUPAULI",
                "SARAIYA"
            }
        }
    };

    public static List<string> GetPanchayatsForBlock(string district, string block)
    {
        var dKey = (district ?? "").Trim().ToUpperInvariant();
        var bKey = (block ?? "").Trim().ToUpperInvariant();
        if (BlockPanchayats.TryGetValue(dKey, out var blocks) && blocks.TryGetValue(bKey, out var list))
        {
            return list.OrderBy(x => x).ToList();
        }
        return new List<string>();
    }

    public static List<(string Name, string? PrimaryPin)> GetBlocksForDistrict(string district)
    {
        var key = (district ?? "").Trim().ToUpperInvariant();
        if (DistrictBlocks.TryGetValue(key, out var blocks))
        {
            return blocks
                .Select(kv => (kv.Key, kv.Value.FirstOrDefault()))
                .OrderBy(x => x.Key)
                .ToList();
        }
        return new List<(string, string?)>();
    }

    public static List<string> GetPinsForBlock(string district, string block)
    {
        var dKey = (district ?? "").Trim().ToUpperInvariant();
        var bKey = (block ?? "").Trim().ToUpperInvariant();
        if (DistrictBlocks.TryGetValue(dKey, out var blocks) && blocks.TryGetValue(bKey, out var pins))
        {
            return pins.ToList();
        }
        return new List<string>();
    }

    public static List<string> GetDistrictsForState(string state)
    {
        var key = (state ?? "").Trim().ToUpperInvariant();
        if (StateDistricts.TryGetValue(key, out var list))
        {
            return list.ToList();
        }
        return new List<string>();
    }
}
