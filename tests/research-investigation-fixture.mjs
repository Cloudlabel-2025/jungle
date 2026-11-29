export function researchCase(station="hunt") {
  return {version:1,station,url:"https://chatgpt.com/share/fictional-new-case",claims:[
    {id:"c1",text:"The fictional campus shop breaks even at thirty sales per day.",verdict:"supported"},
    {id:"c2",text:"Eighty per cent of students will buy lunch here every day.",verdict:"unresolved"},
  ],evidence:[
    {id:"e1",url:"https://example.org/fictional-cost-sheet",quote:"Price 60; variable cost 40; fixed daily cost 600. Thirty sales contribute 600 towards fixed costs.",claimId:"c1",relation:"supports"},
    {id:"e2",url:"https://example.org/fictional-survey",quote:"Eight of ten lunch-club volunteers expressed interest. The survey measured interest, not actual daily purchases.",claimId:"c2",relation:"challenges"},
  ],tests:[{claimId:"c1",evidenceId:"e1",prediction:"Thirty sales at a contribution of twenty should cover the daily fixed cost of six hundred.",observed:"Thirty multiplied by twenty is six hundred, matching the fixed cost in this fictional source."}],finding:"The stated costs support the break-even threshold, but the small volunteer survey cannot establish reliable daily demand.",reflection:"My original research treated expressed interest as demand. Checking the source showed why purchase behaviour still needs testing."};
}
