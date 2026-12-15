/**
 * SIWES Connect course catalogue.
 * These are searchable catalogue entries, not tutor or course records.
 * Tutor availability still comes from the backend API.
 */
const courseCatalogue = [
  {
    category: "Computing & Information Technology",
    type: "Tertiary subject",
    courses: [
      "Computer Science", "Information Technology", "Software Engineering",
      "Computer Engineering", "Information Systems", "Data Science",
      "Cybersecurity", "Artificial Intelligence", "Information Management",
      "Computer Networking", "Informatics", "Information and Communication Technology",
      "Library and Information Science", "Computer Technology"
    ],
  },
  {
    category: "Engineering & Built Environment",
    type: "Tertiary subject",
    courses: [
      "Electrical and Electronics Engineering", "Mechanical Engineering",
      "Civil Engineering", "Chemical Engineering", "Mechatronics Engineering",
      "Telecommunications Engineering", "Petroleum Engineering",
      "Renewable Energy Engineering", "Industrial Engineering",
      "Agricultural Engineering", "Automotive Engineering",
      "Computer Engineering", "Building Technology", "Architecture",
      "Quantity Surveying", "Estate Management", "Urban and Regional Planning"
    ],
  },
  {
    category: "Mathematics & Natural Sciences",
    type: "Tertiary subject",
    courses: [
      "Mathematics", "Statistics", "Physics", "Chemistry", "Biology",
      "Microbiology", "Biochemistry", "Geology", "Environmental Science",
      "Biotechnology", "Industrial Chemistry", "Applied Mathematics",
      "Marine Science", "Zoology", "Botany"
    ],
  },
  {
    category: "Business, Finance & Management",
    type: "Tertiary subject",
    courses: [
      "Accounting", "Economics", "Business Administration", "Banking and Finance",
      "Marketing", "Entrepreneurship", "Human Resource Management",
      "Project Management", "Insurance", "Public Administration",
      "Procurement and Supply Chain Management", "Taxation",
      "Management Studies", "Actuarial Science"
    ],
  },
  {
    category: "Health & Medical Sciences",
    type: "Tertiary subject",
    courses: [
      "Medicine and Surgery", "Nursing", "Pharmacy", "Medical Laboratory Science",
      "Public Health", "Physiotherapy", "Radiography", "Anatomy", "Physiology",
      "Nutrition and Dietetics", "Dentistry", "Optometry", "Environmental Health",
      "Health Information Management", "Veterinary Medicine"
    ],
  },
  {
    category: "Law, Humanities & Social Sciences",
    type: "Tertiary subject",
    courses: [
      "Law", "Political Science", "International Relations", "Sociology",
      "Psychology", "Mass Communication", "English Language", "History",
      "Philosophy", "Linguistics", "Peace and Conflict Studies",
      "Criminology", "Theatre and Film Studies", "Religious Studies",
      "Public Relations", "Development Studies"
    ],
  },
  {
    category: "Education",
    type: "Tertiary subject",
    courses: [
      "Educational Technology", "Curriculum Studies", "Guidance and Counselling",
      "Educational Management", "Early Childhood Education",
      "Primary Education Studies", "Special Education", "Adult Education",
      "Science Education", "Computer Science Education",
      "Mathematics Education", "Technical Education"
    ],
  },
  {
    category: "Agriculture & Food Sciences",
    type: "Tertiary subject",
    courses: [
      "Agricultural Economics", "Crop Science", "Animal Science", "Soil Science",
      "Food Science and Technology", "Forestry", "Fisheries and Aquaculture",
      "Agricultural Extension", "Agronomy", "Horticulture",
      "Food Technology", "Agribusiness"
    ],
  },
  {
    category: "Cloud Computing & DevOps",
    type: "Professional OnDemand",
    courses: [
      "AWS Cloud Practitioner", "AWS Solutions Architect",
      "AWS Developer Associate", "Microsoft Azure Fundamentals",
      "Azure Administrator", "Google Cloud Platform",
      "Linux Administration", "Docker", "Kubernetes", "Terraform",
      "Ansible", "Jenkins", "GitHub Actions", "CI/CD Engineering",
      "OpenShift", "Cloud Security", "Site Reliability Engineering",
      "Cloud Architecture", "Infrastructure as Code", "AWS ECS and EKS"
    ],
  },
  {
    category: "Software Development",
    type: "Professional OnDemand",
    courses: [
      "Python Programming", "JavaScript", "TypeScript", "React.js",
      "Node.js", "Java Programming", "C# and .NET", "PHP Development",
      "Flutter Development", "React Native", "SQL and Database Management",
      "API Development", "Full-Stack Development", "HTML and CSS",
      "Git and GitHub", "Mobile App Development", "Backend Development",
      "Frontend Development", "Web Development", "Django"
    ],
  },
  {
    category: "Data Science & Artificial Intelligence",
    type: "Professional OnDemand",
    courses: [
      "Data Analytics", "Data Engineering", "Microsoft Power BI",
      "Microsoft Excel", "Tableau", "Machine Learning", "Deep Learning",
      "Generative AI", "Prompt Engineering",
      "Natural Language Processing", "Python for Data Science",
      "Business Intelligence", "Data Visualisation", "Big Data Analytics",
      "AI Application Development"
    ],
  },
  {
    category: "Cybersecurity & Networking",
    type: "Professional OnDemand",
    courses: [
      "Ethical Hacking", "Penetration Testing", "Network Security",
      "Cisco CCNA", "CompTIA Security+", "SOC Analysis",
      "Digital Forensics", "Vulnerability Assessment",
      "Incident Response", "CompTIA Network+", "Security Operations",
      "Identity and Access Management", "Cloud Security"
    ],
  },
  {
    category: "Design & Digital Product Skills",
    type: "Professional OnDemand",
    courses: [
      "UI/UX Design", "Figma", "Graphic Design", "Web Design",
      "Video Editing", "Digital Marketing", "Search Engine Optimisation",
      "Content Creation", "Product Design", "WordPress Development",
      "Adobe Photoshop", "Adobe Illustrator", "Motion Graphics",
      "Social Media Management"
    ],
  },
  {
    category: "Professional & Workplace Skills",
    type: "Professional OnDemand",
    courses: [
      "Agile and Scrum", "Professional Project Management",
      "Business Analysis", "Technical Writing", "IT Support",
      "Customer Success", "Product Management", "Microsoft 365",
      "Technical Support", "Entrepreneurship and Startup Development"
    ],
  },
];

export default courseCatalogue;
