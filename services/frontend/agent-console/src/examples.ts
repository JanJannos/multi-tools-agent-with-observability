export interface ToolExamples {
  id: string;
  name: string;
  icon: string;
  description: string;
  examples: string[];
}

export const TOOL_EXAMPLES: ToolExamples[] = [
  {
    id: "calculator",
    name: "Calculator",
    icon: "🧮",
    description: "Math expressions",
    examples: [
      "What is 144 * 33?",
      "Calculate 15% of 2400",
      "What is the square root of 1764?",
      "Compute (89 + 11) * 7",
      "What is 256 divided by 16?",
      "Calculate 2^10",
      "What is 99 + 101?",
      "Compute 3.14 * 25",
      "What is 1000 - 237?",
      "Calculate 50% of 860",
    ],
  },
  {
    id: "weather",
    name: "Weather",
    icon: "🌤️",
    description: "Live city weather",
    examples: [
      "What is the weather in Tel Aviv?",
      "Current weather in New York",
      "What's the weather like in London?",
      "Weather in Tokyo today",
      "Weather in Paris today",
      "Current weather in Berlin",
      "What is the weather in Sydney?",
      "Weather in Chicago",
      "Current weather in Rome",
      "What's the weather like in Dubai?",
    ],
  },
  {
    id: "web_search",
    name: "Web Search",
    icon: "🔍",
    description: "DuckDuckGo lookup",
    examples: [
      "Who invented the World Wide Web?",
      "What is LangGraph used for?",
      "Latest news about renewable energy",
      "Population of Israel 2024",
      "Who discovered gravity?",
      "What is PostgreSQL used for?",
      "How does photosynthesis work?",
      "Where is the Eiffel Tower located?",
      "What is the capital of France?",
      "Latest news about artificial intelligence",
    ],
  },
  {
    id: "unit_converter",
    name: "Unit Converter",
    icon: "📏",
    description: "Unit conversions",
    examples: [
      "Convert 100 miles to km",
      "Convert 72 fahrenheit to celsius",
      "Convert 5 gallons to liters",
      "Convert 180 cm to feet",
      "Convert 10 kg to pounds",
      "Convert 32 celsius to fahrenheit",
      "Convert 2 meters to feet",
      "Convert 500 grams to ounces",
      "Convert 25 miles to km",
      "Convert 1.5 liters to gallons",
    ],
  },
  {
    id: "database_query",
    name: "Database Query",
    icon: "🗄️",
    description: "SQLite product catalog",
    examples: [
      "List all electronics products in the catalog",
      "What are the 3 most expensive products?",
      "How many products are in each category?",
      "Show orders with product names joined",
      "List all furniture products in the catalog",
      "What are the 3 cheapest products?",
      "Show all products sorted by price",
      "How many orders are pending?",
      "List products with stock below 50",
      "Show total quantity ordered per product",
    ],
  },
];
