import dotenv from "dotenv";
dotenv.config();

import mongoose from "mongoose";
import connectDb from "./config/db.js";
import Food from "./models/food.model.js";
import Restaurant from "./models/restaurant.model.js";

const menuTemplates = [
    {
        matches: /pizza|italian/i,
        items: [
            { name: "Margherita Pizza", description: "Classic tomato, mozzarella and basil.", price: 250, category: "Pizza", isVeg: true },
            { name: "Farmhouse Pizza", description: "Loaded with fresh vegetables and cheese.", price: 380, category: "Pizza", isVeg: true },
            { name: "Chicken Pepperoni Pizza", description: "Pepperoni, chicken and melted mozzarella.", price: 420, category: "Pizza", isVeg: false },
            { name: "Garlic Bread", description: "Toasted bread with garlic butter and herbs.", price: 150, category: "Sides", isVeg: true },
            { name: "Penne Alfredo", description: "Penne pasta in a creamy parmesan sauce.", price: 290, category: "Pasta", isVeg: true },
        ],
    },
    {
        matches: /chinese|asian|wok/i,
        items: [
            { name: "Veg Hakka Noodles", description: "Wok-tossed noodles with crisp vegetables.", price: 220, category: "Noodles", isVeg: true },
            { name: "Chicken Fried Rice", description: "Fragrant rice tossed with chicken and vegetables.", price: 280, category: "Rice", isVeg: false },
            { name: "Chilli Paneer", description: "Crispy paneer tossed in a savoury chilli sauce.", price: 260, category: "Starters", isVeg: true },
            { name: "Veg Spring Rolls", description: "Crisp rolls filled with seasoned vegetables.", price: 160, category: "Starters", isVeg: true },
            { name: "Chicken Momos", description: "Steamed chicken dumplings served with spicy dip.", price: 240, category: "Momos", isVeg: false },
        ],
    },
    {
        matches: /burger|american/i,
        items: [
            { name: "Classic Veg Burger", description: "Vegetable patty, lettuce and house sauce.", price: 190, category: "Burgers", isVeg: true },
            { name: "Crispy Chicken Burger", description: "Crispy chicken, fresh lettuce and mayo.", price: 260, category: "Burgers", isVeg: false },
            { name: "Loaded Fries", description: "Golden fries with cheese and house seasoning.", price: 170, category: "Sides", isVeg: true },
            { name: "Onion Rings", description: "Crispy battered onion rings.", price: 140, category: "Sides", isVeg: true },
            { name: "Chocolate Shake", description: "Thick chocolate milkshake.", price: 160, category: "Drinks", isVeg: true },
        ],
    },
    {
        matches: /south indian|dosa|idli|kerala|tamil/i,
        items: [
            { name: "Masala Dosa", description: "Crisp dosa filled with spiced potato.", price: 140, category: "Dosa", isVeg: true },
            { name: "Idli Sambar", description: "Steamed idlis with sambar and chutneys.", price: 110, category: "Breakfast", isVeg: true },
            { name: "Paneer Uttapam", description: "Soft uttapam topped with paneer and vegetables.", price: 180, category: "Uttapam", isVeg: true },
            { name: "Medu Vada", description: "Crisp lentil fritters served with sambar.", price: 100, category: "Snacks", isVeg: true },
            { name: "Filter Coffee", description: "Traditional South Indian filter coffee.", price: 60, category: "Drinks", isVeg: true },
        ],
    },
    {
        matches: /dessert|bakery|cake|cafe/i,
        items: [
            { name: "Chocolate Lava Cake", description: "Warm chocolate cake with a molten centre.", price: 180, category: "Desserts", isVeg: true },
            { name: "Baked Cheesecake", description: "Creamy baked cheesecake with a biscuit base.", price: 240, category: "Desserts", isVeg: true },
            { name: "Chocolate Brownie", description: "Rich chocolate brownie, baked in-house.", price: 150, category: "Desserts", isVeg: true },
            { name: "Blueberry Muffin", description: "Soft muffin with blueberries.", price: 120, category: "Bakery", isVeg: true },
            { name: "Cold Coffee", description: "Chilled coffee blended with milk.", price: 160, category: "Drinks", isVeg: true },
        ],
    },
    {
        matches: /healthy|salad|vegan|mediterranean/i,
        items: [
            { name: "Garden Salad", description: "Fresh greens, seasonal vegetables and lemon dressing.", price: 220, category: "Salads", isVeg: true },
            { name: "Protein Power Bowl", description: "Grains, vegetables and grilled chicken.", price: 320, category: "Bowls", isVeg: false },
            { name: "Falafel Hummus Wrap", description: "Falafel, hummus and crunchy vegetables.", price: 240, category: "Wraps", isVeg: true },
            { name: "Avocado Toast", description: "Sourdough topped with avocado and herbs.", price: 280, category: "Breakfast", isVeg: true },
            { name: "Fruit Yogurt Bowl", description: "Yogurt with fresh fruit and toasted seeds.", price: 190, category: "Bowls", isVeg: true },
        ],
    },
];

const defaultMenu = [
    { name: "Paneer Butter Masala", description: "Paneer in a rich tomato and butter gravy.", price: 280, category: "Main Course", isVeg: true },
    { name: "Dal Tadka", description: "Yellow lentils finished with a spiced tempering.", price: 220, category: "Main Course", isVeg: true },
    { name: "Chicken Tikka", description: "Chargrilled chicken marinated with Indian spices.", price: 340, category: "Starters", isVeg: false },
    { name: "Garlic Naan", description: "Soft naan finished with garlic butter.", price: 65, category: "Breads", isVeg: true },
    { name: "Gulab Jamun", description: "Soft milk dumplings in cardamom syrup.", price: 120, category: "Desserts", isVeg: true },
];

const getMenuForRestaurant = (restaurant) => {
    const restaurantDetails = [
        restaurant.name,
        ...(Array.isArray(restaurant.cuisine) ? restaurant.cuisine : []),
    ].join(" ");

    return menuTemplates.find((template) => template.matches.test(restaurantDetails))?.items || defaultMenu;
};

const seedFoods = async () => {
    try {
        await connectDb();

        if (mongoose.connection.readyState !== 1) {
            throw new Error("MongoDB connection was not established.");
        }

        const restaurants = await Restaurant.find().select("_id name cuisine").lean();

        if (restaurants.length === 0) {
            console.log("No restaurants found; no food items were seeded.");
            return;
        }

        await Food.init();

        const operations = restaurants.flatMap((restaurant) =>
            getMenuForRestaurant(restaurant).map((item) => ({
                updateOne: {
                    filter: { restaurant: restaurant._id, name: item.name },
                    update: {
                        $set: {
                            ...item,
                            image: `https://placehold.co/600x400?text=${encodeURIComponent(item.name)}`,
                            isAvailable: true,
                            restaurant: restaurant._id,
                        },
                    },
                    upsert: true,
                },
            }))
        );

        const result = await Food.bulkWrite(operations, { ordered: true });
        const unchangedCount = result.matchedCount - result.modifiedCount;

        console.log(
            `Food seed complete: inserted ${result.upsertedCount}, updated ${result.modifiedCount}, unchanged ${unchangedCount}.`
        );
    } catch (error) {
        console.error("Food seeding error:", error);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
};

seedFoods();
