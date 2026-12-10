document.querySelectorAll(".widget").forEach(function (widget) {
    widget.addEventListener("click", function () {
        console.log("Opening app:", widget.title);
    });
});
