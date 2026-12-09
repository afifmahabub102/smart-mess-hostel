const express = require("express");
const router = express.Router();

router.use("/auth", require("./auth"));
router.use("/tenants", require("./tenants"));
router.use("/admin", require("./admin"));
router.use('/meals', require('./meals'));
router.use('/receipts', require('./receipts'));
router.use('/bazar', require('./bazar'));
router.use('/expenses', require('./expenses'));
router.use("/monthly-hisab", require("./monthly-hisab"));
router.use("/payments", require("./payments"));
router.use("/settlements", require("./settlements"));
router.use("/disputes", require("./disputes"));
router.use("/audit-logs", require("./audit-logs"));
router.use("/inventory", require("./inventory"));
router.use("/planner", require("./planner"));


module.exports = router;
