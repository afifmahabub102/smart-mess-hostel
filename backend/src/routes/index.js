const express = require("express");
const router = express.Router();

router.use("/auth", require("./auth"));
router.use("/tenants", require("./tenants"));
router.use("/admin", require("./admin"));
router.use('/meals', require('./meals'));
router.use('/receipts', require('./receipts'));
router.use('/bazar', require('./bazar'));
router.use('/expenses', require('./expenses'));


module.exports = router;
