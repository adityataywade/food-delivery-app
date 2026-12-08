
import dotenv from "dotenv";
dotenv.config();

import mongoose from "mongoose";
import connectDb from "./config/db.js";
import Restaurant from "./models/restaurant.model.js";

const sampleRestaurants = [
    {
        name: "Spice Garden",
        image: "https://placehold.co/600x400?text=Spice+Garden",
        description: "Authentic Indian food with delicious flavours.",
        cuisine: ["Indian", "North Indian"],
        rating: 4.5,
        deliveryTime: 30,
        priceForTwo: 400,
        address: "Amravati, Maharashtra",
        isOpen: true
    },
    {
        name: "Chinese Wok",
        image: "https://placehold.co/600x400?text=Chinese+Wok",
        description: "Chinese food, noodles and delicious starters.",
        cuisine: ["Chinese", "Asian"],
        rating: 4.2,
        deliveryTime: 25,
        priceForTwo: 350,
        address: "Amravati, Maharashtra",
        isOpen: true
    },
    {
        name: "Pizza Corner",
        image: "https://placehold.co/600x400?text=Pizza+Corner",
        description: "Freshly baked pizzas and Italian favourites.",
        cuisine: ["Italian", "Pizza"],
        rating: 4.3,
        deliveryTime: 35,
        priceForTwo: 500,
        address: "Amravati, Maharashtra",
        isOpen: true
    }
];

const seedRestaurants = async () => {
    try {
        await connectDb();

        await Restaurant.deleteMany({});
        const restaurants = await Restaurant.insertMany(sampleRestaurants);

        console.log(`${restaurants.length} restaurants inserted successfully.`);
    } catch (error) {
        console.error("Restaurant seeding error:", error);
    } finally {
        await mongoose.disconnect();
    }
};

seedRestaurants();
